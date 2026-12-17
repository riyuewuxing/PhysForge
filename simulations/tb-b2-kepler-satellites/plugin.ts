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
  keplerSatellitesEngine,
  type KeplerSatellitesParams,
  type KeplerSatellitesState,
} from './engine.js';
import { keplerSatellitesPresets } from './presets.js';

const KEPLER_SCALE = 0.48;
const MULTI_R_SCALE = 0.24;
const FOCUS_X = -0.35;
const CENTER_Y = 0.0;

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
  width = 2.4
): void {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.hypot(dx, dy);
  if (len < 3) return;
  const ux = dx / len;
  const uy = dy / len;
  const head = Math.min(9, Math.max(5, len * 0.25));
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

export const keplerSatellitesPlugin: SimulationPluginV2<KeplerSatellitesParams, KeplerSatellitesState> = {
  meta: {
    id: 'tb-b2-kepler-satellites',
    title: '开普勒三定律与多卫星轨道对比',
    textbookRef: '人教版 必修第二册 第七章 第1–4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.0.0',
  },

  paramSchema: [
    {
      key: 'mode',
      kind: 'select',
      label: '天体运动专题',
      defaultValue: 'kepler-area',
      options: [
        { label: '开普勒椭圆轨道与等时面积定律', value: 'kepler-area' },
        { label: '多卫星圆轨道竞速对比（近地/中轨/同步）', value: 'multi-satellite' },
      ],
    },
    {
      key: 'eccentricity',
      kind: 'number',
      label: '椭圆偏心率 e',
      min: 0,
      max: 0.65,
      step: 0.05,
      defaultValue: 0.55,
    },
    {
      key: 'semiMajorA',
      kind: 'number',
      label: '椭圆半长轴 a',
      unit: 'R_E',
      min: 1.2,
      max: 3.0,
      step: 0.2,
      defaultValue: 2.0,
    },
    {
      key: 'customOrbitR',
      kind: 'number',
      label: '自定义卫星轨道半径 r',
      unit: 'R_E',
      min: 1.1,
      max: 6.6,
      step: 0.2,
      defaultValue: 3.5,
    },
  ],

  presets: keplerSatellitesPresets,

  layers: [
    { id: 'sectors', label: '等时间间隔 Δt 扫过扇形面积', defaultVisible: true },
    { id: 'vectors', label: '卫星瞬时速度与万有引力方向', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'r', label: '当前轨道半径 r', unit: 'R_E', color: '#38bdf8' },
    { key: 'speedKms', label: '轨道运行线速度 v', unit: 'km/s', color: '#fbbf24' },
    { key: 'angMom', label: '比角动量 L', unit: 'rel', color: '#4ade80' },
    { key: 'accelCustomMs2', label: '自定义轨向心加速度', unit: 'm/s²', color: '#fb7185' },
  ],

  defaultView: createSafeDefaultView({ minX: -2.47, maxX: 2.92, minY: -1.71, maxY: 1.74 }),

  engine: keplerSatellitesEngine,

  getControlHandles(state, params): ControlHandle[] {
    if (params.mode === 'multi-satellite') {
      const rW = params.customOrbitR * MULTI_R_SCALE;
      return [
        {
          id: 'custom-orbit-r',
          label: `自定义轨道 r = ${params.customOrbitR.toFixed(1)} R_E`,
          position: { x: FOCUS_X + rW * Math.cos(state.angleCustom), y: CENTER_Y + rW * Math.sin(state.angleCustom) },
          origin: { x: FOCUS_X, y: CENTER_Y },
          handleKind: 'radius',
          color: '#fbbf24',
          onDrag(worldPos) {
            const dist = Math.hypot(worldPos.x - FOCUS_X, worldPos.y - CENTER_Y);
            const nextR = clamp(Math.round((dist / MULTI_R_SCALE) * 5) / 5, 1.1, 6.6);
            return { customOrbitR: nextR };
          },
        },
      ];
    }

    const ra = params.semiMajorA * (1 + params.eccentricity) * KEPLER_SCALE;
    return [
      {
        id: 'eccentricity-handle',
        label: `偏心率 e = ${params.eccentricity.toFixed(2)}`,
        position: { x: FOCUS_X - ra, y: CENTER_Y },
        origin: { x: FOCUS_X, y: CENTER_Y },
        handleKind: 'point',
        color: '#f472b6',
        onDrag(worldPos) {
          const dist = Math.max(0.2, FOCUS_X - worldPos.x);
          const nextE = clamp(Math.round((dist / (params.semiMajorA * KEPLER_SCALE) - 1) * 20) / 20, 0, 0.65);
          return { eccentricity: nextE };
        },
      },
    ];
  },

  getForceVectors(state, params): ForceVectorItem[] {
    if (params.mode === 'multi-satellite') {
      const rW = params.customOrbitR * MULTI_R_SCALE;
      const sx = FOCUS_X + rW * Math.cos(state.angleCustom);
      const sy = CENTER_Y + rW * Math.sin(state.angleCustom);
      const fMag = 9.8 / (params.customOrbitR * params.customOrbitR);
      return [
        {
          id: 'sat-gravity',
          label: `a_n = ${fMag.toFixed(2)} m/s²`,
          origin: { x: sx, y: sy },
          force: { x: -Math.cos(state.angleCustom) * fMag * 5, y: -Math.sin(state.angleCustom) * fMag * 5 },
          color: '#fb7185',
          category: 'gravity',
        },
      ];
    }

    const px = FOCUS_X + state.x * KEPLER_SCALE;
    const py = CENTER_Y + state.y * KEPLER_SCALE;
    const invR3 = 1 / Math.max(0.05, Math.pow(state.r, 3));
    return [
      {
        id: 'kepler-gravity',
        label: '万有引力 GMm/r²',
        origin: { x: px, y: py },
        force: { x: -state.x * invR3 * 25, y: -state.y * invR3 * 25 },
        color: '#fb7185',
        category: 'gravity',
      },
    ];
  },

  formatFormulas(state, params): FormulaDisplayItem[] {
    if (params.mode === 'multi-satellite') {
      const r = params.customOrbitR;
      const vKms = 7.91 / Math.sqrt(r);
      const periodMin = 84.4 * Math.pow(r, 1.5);
      return [
        {
          id: 'orbit-speed',
          label: '环绕线速度与第一宇宙速度标度',
          latex: 'v = \\sqrt{\\frac{GM}{r}} = \\frac{v_1}{\\sqrt{r/R_E}}',
          substitutedLatex: `v(${r.toFixed(1)}R_E) = \\frac{7.91}{\\sqrt{${r.toFixed(1)}}} = ${vKms.toFixed(2)}\\,\\text{km/s}`,
        },
        {
          id: 'orbit-period',
          label: '开普勒第三定律周期标度',
          latex: 'T = 2\\pi\\sqrt{\\frac{r^3}{GM}} \\propto r^{3/2}',
          substitutedLatex: `T = ${(periodMin / 60).toFixed(2)}\\,\\text{h}\\;(${periodMin.toFixed(0)}\\,\\text{min})`,
        },
      ];
    }

    return [
      {
        id: 'kepler-2',
        label: '开普勒第二定律（面积速度守恒）',
        latex: '\\frac{\\Delta S}{\\Delta t} = \\frac{1}{2} r v_\\perp = \\text{const}',
        substitutedLatex: `S_{\\text{近}} = ${state.sectorPeri.area.toFixed(3)},\\quad S_{\\text{远}} = ${state.sectorApo.area.toFixed(3)}`,
      },
      {
        id: 'kepler-3',
        label: '开普勒第三定律',
        latex: '\\frac{a^3}{T^2} = \\frac{GM}{4\\pi^2}',
        substitutedLatex: `a = ${params.semiMajorA.toFixed(1)}\\,R_E,\\quad v_{\\text{瞬时}} = ${(state.speedSim * 7.91).toFixed(2)}\\,\\text{km/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'multi-satellite') {
      return {
        width: 800,
        height: 550,
        viewBox: { minX: -2.4, maxX: 2.6, minY: -1.8, maxY: 1.8 },
        title: '多轨道卫星运动对比图',
        primitives: [
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: 0.24, fill: true },
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: 1.05 * MULTI_R_SCALE, dashed: true },
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: params.customOrbitR * MULTI_R_SCALE, dashed: true },
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: 6.62 * MULTI_R_SCALE, dashed: true },
          { kind: 'text', x: 0.2, y: 1.55, text: `r=${params.customOrbitR.toFixed(1)} R_E | v=${(7.91 / Math.sqrt(params.customOrbitR)).toFixed(2)} km/s`, align: 'middle' },
        ],
      };
    }

    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.5, maxX: 2.5, minY: -1.6, maxY: 1.6 },
      title: '开普勒第二定律椭圆扇形面积图',
      primitives: [
        { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: 0.14, fill: true },
        { kind: 'circle', cx: FOCUS_X + state.x * KEPLER_SCALE, cy: CENTER_Y + state.y * KEPLER_SCALE, r: 0.07, fill: true },
        { kind: 'text', x: 0, y: 1.35, text: `e=${params.eccentricity.toFixed(2)} | S1=${state.sectorPeri.area.toFixed(3)} | S2=${state.sectorApo.area.toFixed(3)}`, align: 'middle' },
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
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    const pFocus = worldToScreen(FOCUS_X, CENTER_Y, viewport);
    ctx.save();

    if (params.mode === 'multi-satellite') {
      // 地球主体
      const rEarthPx = 1.0 * MULTI_R_SCALE * ppm;
      const earthGrad = ctx.createRadialGradient(pFocus.x - rEarthPx * 0.3, pFocus.y - rEarthPx * 0.3, 2, pFocus.x, pFocus.y, rEarthPx);
      earthGrad.addColorStop(0, '#7dd3fc');
      earthGrad.addColorStop(0.6, '#0284c7');
      earthGrad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = earthGrad;
      ctx.beginPath();
      ctx.arc(pFocus.x, pFocus.y, rEarthPx, 0, Math.PI * 2);
      ctx.fill();

      const sats = [
        { name: '近地 LEO (1.05 R_E)', r: 1.05, ang: state.angleLeo, col: accentGreen },
        { name: `自定义 (${params.customOrbitR.toFixed(1)} R_E)`, r: params.customOrbitR, ang: state.angleCustom, col: accentAmber },
        { name: '同步 GEO (6.62 R_E)', r: 6.62, ang: state.angleGeo, col: accentRose },
      ];

      for (const s of sats) {
        const rPx = s.r * MULTI_R_SCALE * ppm;
        ctx.strokeStyle = borderCol;
        ctx.setLineDash([4, 4]);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(pFocus.x, pFocus.y, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const wx = FOCUS_X + s.r * MULTI_R_SCALE * Math.cos(s.ang);
        const wy = CENTER_Y + s.r * MULTI_R_SCALE * Math.sin(s.ang);
        const pSat = worldToScreen(wx, wy, viewport);

        ctx.fillStyle = s.col;
        ctx.beginPath();
        ctx.arc(pSat.x, pSat.y, 6, 0, Math.PI * 2);
        ctx.fill();

        if (activeLayers.has('vectors')) {
          const vKms = 7.91 / Math.sqrt(s.r);
          const vLen = vKms * 0.045;
          const pV = worldToScreen(wx - Math.sin(s.ang) * vLen, wy + Math.cos(s.ang) * vLen, viewport);
          drawArrow(ctx, pSat.x, pSat.y, pV.x, pV.y, s.col, 2.2);
        }
      }

      // 右侧口诀与三轨对比卡
      const cardTL = worldToScreen(1.32, 1.38, viewport);
      const cardBR = worldToScreen(2.8, -0.75, viewport);
      ctx.fillStyle = panelFill;
      ctx.strokeStyle = borderCol;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(cardTL.x, cardTL.y, cardBR.x - cardTL.x, cardBR.y - cardTL.y, 10);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = ink;
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('高轨 · 低速 · 大周期', cardTL.x + 12, cardTL.y + 14);
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.fillStyle = accentGreen;
      ctx.fillText(`LEO: 7.72 km/s | 88 min`, cardTL.x + 12, cardTL.y + 42);
      ctx.fillStyle = accentAmber;
      ctx.fillText(
        `自定义: ${(7.91 / Math.sqrt(params.customOrbitR)).toFixed(2)} km/s | ${((84.4 * Math.pow(params.customOrbitR, 1.5)) / 60).toFixed(1)} h`,
        cardTL.x + 12,
        cardTL.y + 68
      );
      ctx.fillStyle = accentRose;
      ctx.fillText(`GEO: 3.07 km/s | 24.0 h`, cardTL.x + 12, cardTL.y + 94);
      ctx.restore();
      return;
    }

    // 开普勒椭圆模式
    const a = params.semiMajorA;
    const e = params.eccentricity;
    const b = a * Math.sqrt(1 - e * e);
    const c = a * e;

    // 椭圆轨道内部柔光填充 + 加粗轨道线
    ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.06)' : 'rgba(56,189,248,0.08)';
    ctx.strokeStyle = accentBlue;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const E = (i * Math.PI * 2) / 72;
      const wx = FOCUS_X + (a * Math.cos(E) - c) * KEPLER_SCALE;
      const wy = CENTER_Y + b * Math.sin(E) * KEPLER_SCALE;
      const sp = worldToScreen(wx, wy, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 长轴虚线 + 近日点/远日点标注
    const pPeri = worldToScreen(FOCUS_X + (a - c) * KEPLER_SCALE, CENTER_Y, viewport);
    const pApo = worldToScreen(FOCUS_X + (-a - c) * KEPLER_SCALE, CENTER_Y, viewport);
    ctx.strokeStyle = borderCol;
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pApo.x, pApo.y);
    ctx.lineTo(pPeri.x, pPeri.y);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = muted;
    ctx.font = '600 11px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('近日点(快)', pPeri.x, pPeri.y + 18);
    ctx.fillText('远日点(慢)', pApo.x, pApo.y + 18);

    // 等时扇形面积填充
    if (activeLayers.has('sectors')) {
      const drawSector = (pts: readonly { x: number; y: number }[], fillCol: string, label: string) => {
        if (pts.length < 2) return;
        ctx.fillStyle = fillCol;
        ctx.beginPath();
        ctx.moveTo(pFocus.x, pFocus.y);
        for (const pt of pts) {
          const sp = worldToScreen(FOCUS_X + pt.x * KEPLER_SCALE, CENTER_Y + pt.y * KEPLER_SCALE, viewport);
          ctx.lineTo(sp.x, sp.y);
        }
        ctx.closePath();
        ctx.fill();

        const mid = pts[Math.floor(pts.length / 2)]!;
        const pMid = worldToScreen(FOCUS_X + mid.x * 0.65 * KEPLER_SCALE, CENTER_Y + mid.y * 0.65 * KEPLER_SCALE, viewport);
        ctx.fillStyle = ink;
        ctx.font = 'bold 11px ui-monospace, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(label, pMid.x, pMid.y);
      };
      drawSector(state.sectorPeri.points, isPaper ? 'rgba(245,158,11,0.32)' : 'rgba(251,191,36,0.28)', `S₁=${state.sectorPeri.area.toFixed(2)}`);
      drawSector(state.sectorApo.points, isPaper ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.26)', `S₂=${state.sectorApo.area.toFixed(2)}`);
    }

    // 中心恒星（带光晕）
    const starR = Math.max(11, ppm * 0.13);
    const halo = ctx.createRadialGradient(pFocus.x, pFocus.y, starR * 0.3, pFocus.x, pFocus.y, starR * 2.4);
    halo.addColorStop(0, isPaper ? 'rgba(245,158,11,0.55)' : 'rgba(251,191,36,0.55)');
    halo.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pFocus.x, pFocus.y, starR * 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = accentAmber;
    ctx.beginPath();
    ctx.arc(pFocus.x, pFocus.y, starR, 0, Math.PI * 2);
    ctx.fill();

    // 右上开普勒第二/三定律实时对账卡片
    const kCardTL = worldToScreen(0.95, 1.38, viewport);
    const kCardBR = worldToScreen(2.75, 0.32, viewport);
    ctx.fillStyle = panelFill;
    ctx.strokeStyle = borderCol;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(kCardTL.x, kCardTL.y, kCardBR.x - kCardTL.x, kCardBR.y - kCardTL.y, 10);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = ink;
    ctx.font = 'bold 12px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('开普勒定律实时验证', kCardTL.x + 12, kCardTL.y + 12);
    ctx.font = '600 11px ui-monospace, monospace';
    ctx.fillStyle = accentAmber;
    ctx.fillText(`近日扇形 S₁ = ${state.sectorPeri.area.toFixed(3)}`, kCardTL.x + 12, kCardTL.y + 38);
    ctx.fillStyle = accentBlue;
    ctx.fillText(`远日扇形 S₂ = ${state.sectorApo.area.toFixed(3)}`, kCardTL.x + 12, kCardTL.y + 60);
    ctx.fillStyle = accentGreen;
    ctx.fillText(`a=${a.toFixed(1)} · e=${e.toFixed(2)} · S₁≡S₂`, kCardTL.x + 12, kCardTL.y + 82);

    // 行星位置与速度矢量
    const wx = FOCUS_X + state.x * KEPLER_SCALE;
    const wy = CENTER_Y + state.y * KEPLER_SCALE;
    const pPlanet = worldToScreen(wx, wy, viewport);
    ctx.fillStyle = accentBlue;
    ctx.beginPath();
    ctx.arc(pPlanet.x, pPlanet.y, Math.max(6, ppm * 0.06), 0, Math.PI * 2);
    ctx.fill();

    if (activeLayers.has('vectors')) {
      const vScale = 0.38;
      const pV = worldToScreen(wx + state.vx * vScale, wy + state.vy * vScale, viewport);
      drawArrow(ctx, pPlanet.x, pPlanet.y, pV.x, pV.y, accentGreen, 2.4);
      ctx.fillStyle = muted;
      ctx.font = '600 11px ui-monospace, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`v=${(state.speedSim * 7.91).toFixed(2)} km/s`, pV.x + 6, pV.y);
    }
    ctx.restore();
  },
};
