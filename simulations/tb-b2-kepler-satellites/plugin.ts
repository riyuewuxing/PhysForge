import {
  getPixelsPerMeter,
  worldToScreen,
  type AnyParamFieldSpec,
  type ControlHandle,
  type DiagramIR,
  type DirectScalarGroup,
  type ForceVectorItem,
  type FormulaDisplayItem,
  type SimulationPluginV2,
  type TelemetryChannelSpec,
} from '@physforge/sim-sdk';
import { createSafeDefaultView } from '../textbookFraming.js';
import {
  drawChromeBall,
  drawCrispVector,
  drawInstrumentPanel,
  labFont,
  labFontScale,
} from '../textbookVisualKit.js';
import {
  GEO_PERIOD_HOURS,
  GEO_R,
  keplerSatellitesEngine,
  LEO_PERIOD_MIN,
  LEO_R,
  SURFACE_PERIOD_MIN,
  V1_KMS,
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

function drawMiniSatellite(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  tangentAng: number,
  accent: string,
  isPaper: boolean
): void {
  const cosA = Math.cos(tangentAng);
  const sinA = Math.sin(tangentAng);
  const pt = (lx: number, ly: number) => ({ x: cx + lx * cosA - ly * sinA, y: cy + lx * sinA + ly * cosA });

  ctx.save();
  ctx.fillStyle = isPaper ? '#0284c7' : '#38bdf8';
  ctx.strokeStyle = isPaper ? '#0f172a' : '#e0f2fe';
  ctx.lineWidth = 1;
  for (const sgn of [-1, 1] as const) {
    const p0 = pt(-3, sgn * 5);
    const p1 = pt(3, sgn * 5);
    const p2 = pt(3, sgn * 15);
    const p3 = pt(-3, sgn * 15);
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.lineTo(p3.x, p3.y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.fillStyle = accent;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 5.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

const KEPLER_PARAM_SCHEMA = [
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
] as const;

export const keplerSatellitesPlugin: SimulationPluginV2<KeplerSatellitesParams, KeplerSatellitesState> = {
  meta: {
    id: 'tb-b2-kepler-satellites',
    title: '开普勒三定律与多卫星轨道对比',
    textbookRef: '人教版 必修第二册 第七章 第1–4节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '基础新授',
    version: '1.1.0',
  },

  paramSchema: KEPLER_PARAM_SCHEMA,

  getParamFields(params): readonly AnyParamFieldSpec[] {
    if (params.mode === 'multi-satellite') {
      return KEPLER_PARAM_SCHEMA.filter((f) => f.key === 'mode' || f.key === 'customOrbitR');
    }
    return KEPLER_PARAM_SCHEMA.filter((f) => f.key !== 'customOrbitR');
  },

  presets: keplerSatellitesPresets,

  layers: [
    { id: 'sectors', label: '等时间间隔 Δt* 扫过扇形面积', defaultVisible: true },
    { id: 'vectors', label: '卫星瞬时速度与万有引力方向', defaultVisible: true },
  ],

  telemetryChannels: [
    { key: 'r', label: '轨道半径 r', unit: 'R_E', color: '#38bdf8' },
    { key: 'speedKms', label: '运行线速度 v', unit: 'km/s', color: '#fbbf24' },
    { key: 'angMom', label: '比角动量 L', unit: 'rel', color: '#4ade80' },
    { key: 'energySim', label: '比机械能 E', unit: 'rel', color: '#fb7185' },
  ],

  getTelemetryChannels(params): readonly TelemetryChannelSpec[] {
    if (params.mode === 'multi-satellite') {
      return [
        { key: 'r', label: '自定义轨半径 r', unit: 'R_E', color: '#38bdf8' },
        { key: 'speedKms', label: '自定义轨线速度 v', unit: 'km/s', color: '#fbbf24' },
        { key: 'angMom', label: '自定义轨比角动量 L', unit: 'rel', color: '#4ade80' },
        { key: 'accelCustomMs2', label: '自定义轨向心加速度 a_n', unit: 'm/s²', color: '#fb7185' },
      ];
    }
    return [
      { key: 'r', label: '椭圆瞬时半径 r', unit: 'R_E', color: '#38bdf8' },
      { key: 'speedKms', label: '椭圆瞬时线速度 v', unit: 'km/s', color: '#fbbf24' },
      { key: 'angMom', label: '椭圆比角动量 L', unit: 'rel', color: '#4ade80' },
      { key: 'energySim', label: '椭圆比机械能 E', unit: 'rel', color: '#fb7185' },
    ];
  },

  defaultView: createSafeDefaultView({ minX: -2.47, maxX: 2.92, minY: -1.71, maxY: 1.74 }),

  engine: keplerSatellitesEngine,

  getDirectScalarGroups(params): readonly DirectScalarGroup[] {
    if (params.mode === 'multi-satellite') {
      return [
        {
          id: 'sat-orbit-input',
          label: `自定义轨道 r=${params.customOrbitR.toFixed(1)}R_E`,
          keys: ['customOrbitR'],
          position: { x: 2.05, y: -1.32 },
          requiredLayer: 'vectors',
        },
      ];
    }
    return [
      {
        id: 'kepler-orbit-params',
        label: `半长轴 a=${params.semiMajorA.toFixed(1)}R_E / e=${params.eccentricity.toFixed(2)}`,
        keys: ['semiMajorA', 'eccentricity'],
        position: { x: 1.92, y: -1.25 },
        requiredLayer: 'sectors',
      },
    ];
  },

  getControlHandles(state, params): ControlHandle[] {
    if (params.mode === 'multi-satellite') {
      const rW = params.customOrbitR * MULTI_R_SCALE;
      const satPos = { x: FOCUS_X + rW * Math.cos(state.angleCustom), y: CENTER_Y + rW * Math.sin(state.angleCustom) };
      return [
        {
          id: 'custom-orbit-r',
          label: `拖动卫星矢径调轨道 r = ${params.customOrbitR.toFixed(1)} R_E`,
          position: satPos,
          origin: { x: FOCUS_X, y: CENTER_Y },
          hitSegment: { from: { x: FOCUS_X, y: CENTER_Y }, to: satPos },
          showLabelWhenIdle: false,
          handleKind: 'radius',
          color: '#fbbf24',
          onDrag(worldPos) {
            const dist = Math.hypot(worldPos.x - FOCUS_X, worldPos.y - CENTER_Y);
            const nextR = clamp(Math.round((dist / MULTI_R_SCALE) * 10) / 10, 1.1, 6.6);
            return { customOrbitR: nextR };
          },
        },
      ];
    }

    const ra = params.semiMajorA * (1 + params.eccentricity) * KEPLER_SCALE;
    const apoPos = { x: FOCUS_X - ra, y: CENTER_Y };
    return [
      {
        id: 'eccentricity-handle',
        label: `拖远日点调偏心率 e = ${params.eccentricity.toFixed(2)}`,
        position: apoPos,
        origin: { x: FOCUS_X, y: CENTER_Y },
        hitSegment: { from: apoPos, to: { x: FOCUS_X, y: CENTER_Y } },
        showLabelWhenIdle: false,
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
      const vKms = V1_KMS / Math.sqrt(r);
      const periodMin = SURFACE_PERIOD_MIN * Math.pow(r, 1.5);
      return [
        {
          id: 'orbit-speed',
          label: '自定义圆轨道线速度（地表 r=1.00 R_E 时 v₁=7.91 km/s）',
          latex: 'v = \\sqrt{\\frac{GM}{r}} = \\frac{v_1}{\\sqrt{r/R_E}}',
          substitutedLatex: `v(${r.toFixed(1)}R_E) = \\frac{7.91}{\\sqrt{${r.toFixed(1)}}} = ${vKms.toFixed(2)}\\,\\text{km/s}`,
        },
        {
          id: 'orbit-period',
          label: '自定义圆轨道周期（地表理论基准 T₁=84.4 min）',
          latex: 'T = T_1 (r/R_E)^{3/2} \\propto r^{3/2}',
          substitutedLatex: `T = ${(periodMin / 60).toFixed(2)}\\,\\text{h}\\;(${periodMin.toFixed(1)}\\,\\text{min})`,
        },
      ];
    }

    const rp = params.semiMajorA * (1 - params.eccentricity);
    return [
      {
        id: 'kepler-2',
        label: '开普勒第二定律（点质量假设 · 等约化时间面积守恒）',
        latex: '\\frac{\\Delta S}{\\Delta t^*} = \\frac{1}{2} r v_\\perp = \\text{const}',
        substitutedLatex: `S_1 = ${state.sectorPeri.area.toFixed(3)},\\quad S_2 = ${state.sectorApo.area.toFixed(3)},\\quad r_p=${rp.toFixed(2)}\\,R_E`,
      },
      {
        id: 'kepler-3',
        label: '开普勒第三定律（椭圆瞬时量）',
        latex: '\\frac{a^3}{T^2} = \\frac{GM}{4\\pi^2}',
        substitutedLatex: `a = ${params.semiMajorA.toFixed(1)}\\,R_E,\\; r = ${state.r.toFixed(2)}\\,R_E,\\; v = ${(state.speedSim * V1_KMS).toFixed(2)}\\,\\text{km/s}`,
      },
    ];
  },

  exportDiagramIR(state, params): DiagramIR {
    if (params.mode === 'multi-satellite') {
      const vKms = V1_KMS / Math.sqrt(params.customOrbitR);
      const periodMin = SURFACE_PERIOD_MIN * Math.pow(params.customOrbitR, 1.5);
      return {
        width: 800,
        height: 550,
        viewBox: { minX: -2.4, maxX: 2.6, minY: -1.8, maxY: 1.8 },
        title: '多轨道卫星运动对比图（跟踪：自定义圆轨道）',
        primitives: [
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: 0.24, fill: true },
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: LEO_R * MULTI_R_SCALE, dashed: true },
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: params.customOrbitR * MULTI_R_SCALE, dashed: true },
          { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: GEO_R * MULTI_R_SCALE, dashed: true },
          { kind: 'text', x: 0.1, y: 1.56, text: `自定义 r=${params.customOrbitR.toFixed(1)} R_E | v=${vKms.toFixed(2)} km/s | T=${(periodMin / 60).toFixed(2)} h`, align: 'middle' },
          { kind: 'text', x: 0.1, y: -1.58, text: `LEO 1.05 R_E (T=${LEO_PERIOD_MIN.toFixed(1)} min) | GEO 6.62 R_E (T=${GEO_PERIOD_HOURS.toFixed(1)} h)`, align: 'middle' },
        ],
      };
    }

    const a = params.semiMajorA;
    const e = params.eccentricity;
    const b = a * Math.sqrt(1 - e * e);
    const c = a * e;
    const ellipsePts: { x: number; y: number }[] = [];
    for (let i = 0; i <= 72; i++) {
      const E = (i * Math.PI * 2) / 72;
      ellipsePts.push({
        x: FOCUS_X + (a * Math.cos(E) - c) * KEPLER_SCALE,
        y: CENTER_Y + b * Math.sin(E) * KEPLER_SCALE,
      });
    }
    const periSectorPts = state.sectorPeri.points.length >= 2
      ? [
          { x: FOCUS_X, y: CENTER_Y },
          ...state.sectorPeri.points.map((pt) => ({ x: FOCUS_X + pt.x * KEPLER_SCALE, y: CENTER_Y + pt.y * KEPLER_SCALE })),
        ]
      : [];
    const apoSectorPts = state.sectorApo.points.length >= 2
      ? [
          { x: FOCUS_X, y: CENTER_Y },
          ...state.sectorApo.points.map((pt) => ({ x: FOCUS_X + pt.x * KEPLER_SCALE, y: CENTER_Y + pt.y * KEPLER_SCALE })),
        ]
      : [];
    const k3Ratio = Math.pow(a, 3) / Math.max(1e-9, state.periodSim * state.periodSim);
    const pPlanet = { x: FOCUS_X + state.x * KEPLER_SCALE, y: CENTER_Y + state.y * KEPLER_SCALE };
    const pPeri = { x: FOCUS_X + (a - c) * KEPLER_SCALE, y: CENTER_Y };
    const pApo = { x: FOCUS_X + (-a - c) * KEPLER_SCALE, y: CENTER_Y };
    const isThirdLaw = e < 0.45 && a >= 2.6;
    const title = isThirdLaw
      ? '开普勒第三定律与椭圆轨道图（a³/T² = const）'
      : '开普勒第二定律椭圆扇形面积图（点质量中心天体）';

    return {
      width: 800,
      height: 550,
      viewBox: { minX: -2.6, maxX: 2.4, minY: -1.65, maxY: 1.65 },
      title,
      primitives: [
        { kind: 'polyline', points: ellipsePts, closed: true },
        { kind: 'line', x1: pApo.x, y1: pApo.y, x2: pPeri.x, y2: pPeri.y, dashed: true },
        ...(periSectorPts.length >= 3 ? [{ kind: 'polyline' as const, points: periSectorPts, closed: true }] : []),
        ...(apoSectorPts.length >= 3 ? [{ kind: 'polyline' as const, points: apoSectorPts, closed: true }] : []),
        { kind: 'line', x1: FOCUS_X, y1: CENTER_Y, x2: pPlanet.x, y2: pPlanet.y },
        { kind: 'circle', cx: FOCUS_X, cy: CENTER_Y, r: 0.14, fill: true },
        ...(e > 0.08 ? [{ kind: 'circle' as const, cx: FOCUS_X - 2 * c * KEPLER_SCALE, cy: CENTER_Y, r: 0.04 }] : []),
        { kind: 'circle', cx: pPlanet.x, cy: pPlanet.y, r: 0.07, fill: true },
        {
          kind: 'text',
          x: -0.1,
          y: 1.4,
          text: isThirdLaw
            ? `a=${a.toFixed(1)} R_E | T*=${state.periodSim.toFixed(2)} | a³/T*²=${k3Ratio.toFixed(5)} | S1=${state.sectorPeri.area.toFixed(3)}=S2`
            : `a=${a.toFixed(1)} R_E | e=${e.toFixed(2)} | S1=${state.sectorPeri.area.toFixed(3)} | S2=${state.sectorApo.area.toFixed(3)}`,
          align: 'middle',
        },
        { kind: 'text', x: pPeri.x, y: pPeri.y - 0.18, text: '近日点 (S1)', align: 'middle' },
        { kind: 'text', x: pApo.x, y: pApo.y - 0.18, text: '远日点 (S2)', align: 'middle' },
      ],
    };
  },

  renderCanvas(ctx, state, params, viewport, activeLayers) {
    const isPaper = viewport.theme === 'projector';
    const ppm = getPixelsPerMeter(viewport);
    const fs = labFontScale(viewport);
    const ink = isPaper ? '#0f172a' : '#e2e8f0';
    const muted = isPaper ? '#475569' : '#94a3b8';
    const borderCol = isPaper ? '#94a3b8' : 'rgba(148,163,184,0.35)';
    const accentBlue = isPaper ? '#0369a1' : '#38bdf8';
    const accentRose = isPaper ? '#be123c' : '#fb7185';
    const accentAmber = isPaper ? '#b45309' : '#fbbf24';
    const accentGreen = isPaper ? '#15803d' : '#4ade80';

    const pFocus = worldToScreen(FOCUS_X, CENTER_Y, viewport);
    ctx.save();

    if (params.mode === 'multi-satellite') {
      const rEarthPx = Math.max(16, 1.0 * MULTI_R_SCALE * ppm);
      const atmo = ctx.createRadialGradient(pFocus.x, pFocus.y, rEarthPx * 0.85, pFocus.x, pFocus.y, rEarthPx * 1.45);
      atmo.addColorStop(0, 'rgba(56,189,248,0.42)');
      atmo.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = atmo;
      ctx.beginPath();
      ctx.arc(pFocus.x, pFocus.y, rEarthPx * 1.45, 0, Math.PI * 2);
      ctx.fill();

      const earthGrad = ctx.createRadialGradient(
        pFocus.x - rEarthPx * 0.32,
        pFocus.y - rEarthPx * 0.32,
        2,
        pFocus.x,
        pFocus.y,
        rEarthPx
      );
      earthGrad.addColorStop(0, '#bae6fd');
      earthGrad.addColorStop(0.45, '#0284c7');
      earthGrad.addColorStop(1, '#0c4a6e');
      ctx.fillStyle = earthGrad;
      ctx.strokeStyle = isPaper ? '#0369a1' : '#7dd3fc';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(pFocus.x, pFocus.y, rEarthPx, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = 'rgba(74,222,128,0.45)';
      ctx.beginPath();
      ctx.ellipse(pFocus.x - rEarthPx * 0.2, pFocus.y - rEarthPx * 0.15, rEarthPx * 0.35, rEarthPx * 0.22, -0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(pFocus.x + rEarthPx * 0.28, pFocus.y + rEarthPx * 0.2, rEarthPx * 0.25, rEarthPx * 0.18, 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.font = labFont(9.5, viewport, 700, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('地球', pFocus.x, pFocus.y);

      const sats = [
        { tag: 'LEO', r: LEO_R, ang: state.angleLeo, col: accentGreen, labelOff: -14 },
        { tag: '自定义', r: params.customOrbitR, ang: state.angleCustom, col: accentAmber, labelOff: -16 },
        { tag: 'GEO', r: GEO_R, ang: state.angleGeo, col: accentRose, labelOff: 16 },
      ] as const;

      for (const s of sats) {
        const rPx = s.r * MULTI_R_SCALE * ppm;
        ctx.strokeStyle = s.tag === '自定义' ? s.col : isPaper ? 'rgba(100,116,139,0.52)' : 'rgba(148,163,184,0.36)';
        ctx.setLineDash(s.tag === '自定义' ? [6, 4] : [4, 5]);
        ctx.lineWidth = s.tag === '自定义' ? 2 : 1.4;
        ctx.beginPath();
        ctx.arc(pFocus.x, pFocus.y, rPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);

        const trailSpan = clamp(0.65 / Math.pow(s.r, 0.65), 0.14, 0.72);
        ctx.strokeStyle = s.col;
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        for (let k = 0; k <= 16; k++) {
          const a = s.ang - trailSpan * (1 - k / 16);
          const tx = FOCUS_X + s.r * MULTI_R_SCALE * Math.cos(a);
          const ty = CENTER_Y + s.r * MULTI_R_SCALE * Math.sin(a);
          const tp = worldToScreen(tx, ty, viewport);
          if (k === 0) ctx.moveTo(tp.x, tp.y);
          else ctx.lineTo(tp.x, tp.y);
        }
        ctx.stroke();

        const wx = FOCUS_X + s.r * MULTI_R_SCALE * Math.cos(s.ang);
        const wy = CENTER_Y + s.r * MULTI_R_SCALE * Math.sin(s.ang);
        const pSat = worldToScreen(wx, wy, viewport);
        const screenTangent = Math.atan2(-Math.cos(s.ang), -Math.sin(s.ang));
        drawMiniSatellite(ctx, pSat.x, pSat.y, screenTangent, s.col, isPaper);

        if (activeLayers.has('vectors')) {
          const vKms = V1_KMS / Math.sqrt(s.r);
          const vLen = vKms * 0.048;
          const pV = worldToScreen(wx - Math.sin(s.ang) * vLen, wy + Math.cos(s.ang) * vLen, viewport);
          drawCrispVector(ctx, pSat.x, pSat.y, pV.x, pV.y, s.col, `${s.tag} ${vKms.toFixed(2)}`, isPaper, viewport, s.labelOff);
        }
      }

      // 右侧精密多轨卫星竞速对账面板（限制文字在卡片内边距中防溢出）
      const cardTL = worldToScreen(1.22, 1.56, viewport);
      const cardBR = worldToScreen(2.90, -1.32, viewport);
      const cardW = cardBR.x - cardTL.x;
      const card = drawInstrumentPanel(
        ctx,
        cardTL.x,
        cardTL.y,
        cardW,
        cardBR.y - cardTL.y,
        '高轨·低速·大周期（自定义轨）',
        isPaper,
        viewport
      );

      const lx = cardTL.x + 10;
      const innerMaxW = Math.max(48, cardW - 20);
      const barW = innerMaxW;
      let ly = card.innerT + 6;
      const availH = Math.max(120, cardBR.y - card.innerT - 12);
      const blockH = Math.min(Math.round(52 * fs), Math.floor((availH - Math.round(36 * fs)) / 3));

      const rows = [
        {
          title: `近地 LEO (${LEO_R.toFixed(2)} R_E)`,
          v: V1_KMS / Math.sqrt(LEO_R),
          period: `${LEO_PERIOD_MIN.toFixed(1)} min`,
          col: accentGreen,
        },
        {
          title: `★ 自定义 (${params.customOrbitR.toFixed(1)} R_E)`,
          v: V1_KMS / Math.sqrt(params.customOrbitR),
          period: `${((SURFACE_PERIOD_MIN * Math.pow(params.customOrbitR, 1.5)) / 60).toFixed(2)} h`,
          col: accentAmber,
        },
        {
          title: `同步 GEO (${GEO_R.toFixed(2)} R_E)`,
          v: V1_KMS / Math.sqrt(GEO_R),
          period: `${GEO_PERIOD_HOURS.toFixed(1)} h`,
          col: accentRose,
        },
      ] as const;

      for (const row of rows) {
        ctx.textAlign = 'left';
        ctx.textBaseline = 'top';
        ctx.fillStyle = row.col;
        ctx.font = labFont(10.5, viewport, 700, false);
        ctx.fillText(row.title, lx, ly, innerMaxW);
        ctx.fillStyle = ink;
        ctx.font = labFont(10, viewport, 600, true);
        ctx.fillText(`v=${row.v.toFixed(2)} km/s · T=${row.period}`, lx, ly + Math.round(15 * fs), innerMaxW);

        const by = ly + Math.round(30 * fs);
        ctx.fillStyle = isPaper ? '#e2e8f0' : 'rgba(51,65,85,0.75)';
        ctx.beginPath();
        ctx.roundRect(lx, by, barW, 6, 3);
        ctx.fill();
        ctx.fillStyle = row.col;
        ctx.beginPath();
        ctx.roundRect(lx, by, Math.max(6, barW * clamp(row.v / V1_KMS, 0, 1)), 6, 3);
        ctx.fill();
        ly += Math.max(40, blockH);
      }

      ctx.fillStyle = muted;
      ctx.font = labFont(9.5, viewport, 600, true);
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText('基准 1.00 R_E: 7.91 km/s · 84.4 min', lx, ly + 2, innerMaxW);
      ctx.fillText(`约化 t*=${state.t.toFixed(2)} (GM=1, R_E=1)`, lx, ly + Math.round(16 * fs), innerMaxW);
      ctx.restore();
      return;
    }

    // === 模式二：开普勒椭圆轨道与等时面积定律精密星图仪 ===
    const a = params.semiMajorA;
    const e = params.eccentricity;
    const b = a * Math.sqrt(1 - e * e);
    const c = a * e;
    const rp = a * (1 - e);

    ctx.fillStyle = isPaper ? 'rgba(2,132,199,0.06)' : 'rgba(56,189,248,0.08)';
    ctx.strokeStyle = accentBlue;
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    for (let i = 0; i <= 84; i++) {
      const E = (i * Math.PI * 2) / 84;
      const wx = FOCUS_X + (a * Math.cos(E) - c) * KEPLER_SCALE;
      const wy = CENTER_Y + b * Math.sin(E) * KEPLER_SCALE;
      const sp = worldToScreen(wx, wy, viewport);
      if (i === 0) ctx.moveTo(sp.x, sp.y);
      else ctx.lineTo(sp.x, sp.y);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const pPeri = worldToScreen(FOCUS_X + (a - c) * KEPLER_SCALE, CENTER_Y, viewport);
    const pApo = worldToScreen(FOCUS_X + (-a - c) * KEPLER_SCALE, CENTER_Y, viewport);
    const pF2 = worldToScreen(FOCUS_X - 2 * c * KEPLER_SCALE, CENTER_Y, viewport);
    ctx.strokeStyle = borderCol;
    ctx.setLineDash([5, 4]);
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(pApo.x, pApo.y);
    ctx.lineTo(pPeri.x, pPeri.y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (e > 0.08) {
      ctx.strokeStyle = muted;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(pF2.x - 5, pF2.y);
      ctx.lineTo(pF2.x + 5, pF2.y);
      ctx.moveTo(pF2.x, pF2.y - 5);
      ctx.lineTo(pF2.x, pF2.y + 5);
      ctx.stroke();
      ctx.fillStyle = muted;
      ctx.font = labFont(9.5, viewport, 600, true);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText('空焦点 F₂', pF2.x, pF2.y + 10);
    }

    // 近日点 / 远日点标签放在点位下方外侧并避开扇形区
    for (const [pt, txt, col, yOff] of [
      [pPeri, '近日点 (最快)', accentAmber, 20],
      [pApo, '远日点 (最慢)', accentBlue, 20],
    ] as const) {
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = labFont(10.5, viewport, 700, false);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(txt, pt.x, pt.y + yOff);
    }

    // 等时扫过扇形面积 S₁（近日，标签置右外侧上方）与 S₂（远日，标签置左外侧上方）
    if (activeLayers.has('sectors')) {
      const drawSector = (
        pts: readonly { x: number; y: number }[],
        fillCol: string,
        strokeCol: string,
        label: string,
        labelPos: { x: number; y: number }
      ) => {
        if (pts.length < 2) return;
        ctx.fillStyle = fillCol;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(pFocus.x, pFocus.y);
        for (const pt of pts) {
          const sp = worldToScreen(FOCUS_X + pt.x * KEPLER_SCALE, CENTER_Y + pt.y * KEPLER_SCALE, viewport);
          ctx.lineTo(sp.x, sp.y);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.font = labFont(10.5, viewport, 700, true);
        const tw = ctx.measureText(label).width + 10;
        ctx.fillStyle = isPaper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)';
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.roundRect(labelPos.x - tw * 0.5, labelPos.y - 9, tw, 18, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = strokeCol;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(label, labelPos.x, labelPos.y);
      };
      drawSector(
        state.sectorPeri.points,
        isPaper ? 'rgba(245,158,11,0.34)' : 'rgba(251,191,36,0.28)',
        accentAmber,
        `S₁=${state.sectorPeri.area.toFixed(2)}`,
        { x: pPeri.x + 48, y: pPeri.y - 12 }
      );
      drawSector(
        state.sectorApo.points,
        isPaper ? 'rgba(2,132,199,0.28)' : 'rgba(56,189,248,0.26)',
        accentBlue,
        `S₂=${state.sectorApo.area.toFixed(2)}`,
        { x: pApo.x - 16, y: pApo.y - 28 }
      );
    }

    // 中心点质量天体
    const starR = Math.max(12, ppm * 0.135);
    const halo = ctx.createRadialGradient(pFocus.x, pFocus.y, starR * 0.25, pFocus.x, pFocus.y, starR * 2.4);
    halo.addColorStop(0, '#fef9c3');
    halo.addColorStop(0.35, 'rgba(251,191,36,0.72)');
    halo.addColorStop(0.7, 'rgba(245,158,11,0.20)');
    halo.addColorStop(1, 'rgba(251,191,36,0)');
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.arc(pFocus.x, pFocus.y, starR * 2.4, 0, Math.PI * 2);
    ctx.fill();

    const sunGrad = ctx.createRadialGradient(pFocus.x - 4, pFocus.y - 4, 2, pFocus.x, pFocus.y, starR);
    sunGrad.addColorStop(0, '#ffffff');
    sunGrad.addColorStop(0.45, '#fde047');
    sunGrad.addColorStop(1, '#d97706');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(pFocus.x, pFocus.y, starR, 0, Math.PI * 2);
    ctx.fill();

    // 右上精密玻璃仪器：开普勒第二/三定律实时对账面板（限制文字在卡片内边距中防溢出）
    const kCardTL = worldToScreen(1.02, 1.56, viewport);
    const kCardBR = worldToScreen(2.90, -0.14, viewport);
    const kCardW = kCardBR.x - kCardTL.x;
    const kCard = drawInstrumentPanel(
      ctx,
      kCardTL.x,
      kCardTL.y,
      kCardW,
      kCardBR.y - kCardTL.y,
      '开普勒验证仪（点质量中心）',
      isPaper,
      viewport
    );
    const lx = kCardTL.x + 10;
    const kInnerW = Math.max(48, kCardW - 20);
    let ly = kCard.innerT + 6;
    const kAvailH = Math.max(84, kCardBR.y - kCard.innerT - 10);
    const lh = Math.min(Math.round(21 * fs), Math.floor(kAvailH / 5));
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.font = labFont(10.5, viewport, 700, true);
    ctx.fillStyle = accentAmber;
    ctx.fillText(`近日扇形 S₁ = ${state.sectorPeri.area.toFixed(3)}`, lx, ly, kInnerW);
    ly += lh;
    ctx.fillStyle = accentBlue;
    ctx.fillText(`远日扇形 S₂ = ${state.sectorApo.area.toFixed(3)}`, lx, ly, kInnerW);
    ly += lh;
    ctx.fillStyle = accentGreen;
    ctx.fillText(`等时面积守恒：S₁ ≡ S₂ ✓`, lx, ly, kInnerW);
    ly += lh;
    ctx.fillStyle = muted;
    ctx.font = labFont(9.5, viewport, 600, true);
    ctx.fillText(`a=${a.toFixed(1)} · e=${e.toFixed(2)} · r_p=${rp.toFixed(2)} R_E`, lx, ly, kInnerW);
    ly += lh;
    ctx.fillText(`t*=${state.t.toFixed(2)} · r=${state.r.toFixed(2)} R_E`, lx, ly, kInnerW);

    // 矢径连线 + 行星球 + 速度/引力矢量
    const wx = FOCUS_X + state.x * KEPLER_SCALE;
    const wy = CENTER_Y + state.y * KEPLER_SCALE;
    const pPlanet = worldToScreen(wx, wy, viewport);

    ctx.strokeStyle = isPaper ? 'rgba(245,158,11,0.55)' : 'rgba(251,191,36,0.45)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pFocus.x, pFocus.y);
    ctx.lineTo(pPlanet.x, pPlanet.y);
    ctx.stroke();

    drawChromeBall(ctx, pPlanet.x, pPlanet.y, Math.max(8.5, ppm * 0.082), '#38bdf8', isPaper);

    if (activeLayers.has('vectors')) {
      const vScale = 0.42;
      const pV = worldToScreen(wx + state.vx * vScale, wy + state.vy * vScale, viewport);
      const vOffY = state.vy >= 0 ? -24 : 24;
      drawCrispVector(
        ctx,
        pPlanet.x,
        pPlanet.y,
        pV.x,
        pV.y,
        accentGreen,
        `v=${(state.speedSim * V1_KMS).toFixed(2)} km/s`,
        isPaper,
        viewport,
        vOffY
      );
      const rMag = Math.max(0.1, Math.hypot(state.x, state.y));
      const fLen = clamp(0.42 / (rMag * 0.68), 0.22, 0.52);
      const pF = worldToScreen(wx - (state.x / rMag) * fLen, wy - (state.y / rMag) * fLen, viewport);
      // Offset gravity pill away from radial line, velocity label, and periapsis/apoapsis captions
      const fMidX = (pPlanet.x + pF.x) * 0.5;
      const fMidY = (pPlanet.y + pF.y) * 0.5;
      let fOffY = state.y >= 0 ? 28 : -28;
      for (const cap of [pPeri, pApo]) {
        const capTop = cap.y + 18;
        const capBot = cap.y + 42;
        if (Math.abs(fMidX - cap.x) < 62 && fMidY + fOffY > capTop - 14 && fMidY + fOffY < capBot + 14) {
          fOffY = -28;
        }
      }
      drawCrispVector(ctx, pPlanet.x, pPlanet.y, pF.x, pF.y, accentRose, 'F_引', isPaper, viewport, fOffY);
    }

    if (rp < 1.0) {
      const noteText = '注：r_p<1R_E，按点质量处理（非表面碰撞）';
      ctx.font = labFont(9.5, viewport, 600, false);
      const nw = ctx.measureText(noteText).width + 12;
      // Reserve bottom-left zoom toolbar pill area in addition to host overlayOcclusions.
      let nx = 14;
      let ny = viewport.height - 8;
      const occlusions = [
        ...(viewport.overlayOcclusions ?? []),
        { left: 0, right: 150, top: viewport.height - 46, bottom: viewport.height },
      ];
      for (const o of occlusions) {
        if (!(nx + nw <= o.left || nx >= o.right || ny <= o.top || ny - 18 >= o.bottom)) {
          ny = Math.min(ny, o.top - 8);
        }
      }
      if (ny < 26) {
        nx = Math.min(Math.max(14, viewport.width - nw - 14), 160);
        ny = viewport.height - 10;
      }
      ctx.fillStyle = isPaper ? 'rgba(248,250,252,0.9)' : 'rgba(15,23,42,0.82)';
      ctx.beginPath();
      ctx.roundRect(nx - 4, ny - 16, nw, 18, 4);
      ctx.fill();
      ctx.fillStyle = muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(noteText, nx + 2, ny - 1);
    }
    ctx.restore();
  },
};
export default keplerSatellitesPlugin;
