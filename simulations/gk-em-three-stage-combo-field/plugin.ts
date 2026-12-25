import { defineSimulationPlugin, worldToScreen, type ParamFieldSpec, type ParamValue } from '@physforge/sim-sdk';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  getThreeStageGeometry,
  stepThreeStage,
  type ThreeStageComboParams,
  type ThreeStageComboState,
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<ThreeStageComboParams>[] = [
  { key: 'uAccelV', kind: 'number', label: '加速电压 U₁', unit: 'V', min: 6, max: 36, step: 1, defaultValue: 18 },
  { key: 'uDeflectV', kind: 'number', label: '偏转电压 U₂', unit: 'V', min: -24, max: 24, step: 1, defaultValue: 12 },
  { key: 'bFieldT', kind: 'number', label: '磁感应强度 B（+向里/−向外）', unit: 'T', min: -6, max: 6, step: 0.01, defaultValue: 2.2 },
  { key: 'bWidthM', kind: 'number', label: '磁场宽度 W_B', unit: 'm', min: 1.0, max: 4.5, step: 0.1, defaultValue: 2.8 },
  { key: 'chargeC', kind: 'number', label: '电荷量 q', unit: 'C', min: -2, max: 2, step: 0.5, defaultValue: 1 },
  { key: 'massKg', kind: 'number', label: '质量 m', unit: 'kg', min: 0.5, max: 4, step: 0.5, defaultValue: 1 },
  {
    key: 'compareMode',
    kind: 'select',
    label: '同屏轨迹对比',
    options: [
      { label: '单粒子轨迹', value: 'single' },
      { label: '同位素对比 (m₂ = 2m)', value: 'isotope-2x' },
      { label: '异种电荷对比 (−q)', value: 'opposite-charge' },
    ],
    defaultValue: 'single',
  },
];

export const threeStageComboFieldPlugin = defineSimulationPlugin<ThreeStageComboParams, ThreeStageComboState>({
  meta: {
    id: 'gk-em-three-stage-combo-field',
    title: '加速电场 + 偏转电场 + 有界磁场三段拼接综合',
    textbookRef: '人教版 选择性必修二 第一章 高考理综压轴专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },
  paramSchema,
  presets: [
    {
      id: 'standard-three-stage',
      name: '1. 标准三段拼接（加速→偏转→磁场）',
      description: '正电荷经 U₁ 加速后在 U₂ 偏转板向下偏折，再进入垂直向里的有界匀强磁场向上偏转。',
      params: { uAccelV: 18, uDeflectV: 12, bFieldT: 2.2, bWidthM: 2.8, chargeC: 1, massKg: 1, compareMode: 'single' },
    },
    {
      id: 'critical-tangent-bmin',
      name: '2. 临界相切不出右边界（求解 B_min）',
      description: '全精度临界磁感应强度满足 R(1−sinθ) = W_B（本组约 2.901341 T）；预设值 2.91 T 略高于临界（提前 8.33 mm 折返），可点击“恢复精确 B_临”验证切触。',
      params: { uAccelV: 18, uDeflectV: 12, bFieldT: 2.91, bWidthM: 2.8, chargeC: 1, massKg: 1, compareMode: 'single' },
    },
    {
      id: 'return-to-deflect-field',
      name: '3. 强磁场折返离开磁场左边界',
      description: '增大 B 使回旋半径缩小，粒子从磁场左边界反向飞出；当 |y| > 1.3 m 时绕过上/下极板进入板外无场漂移区，|y| < 1.3 m 时从开口重入偏转电场。',
      params: { uAccelV: 18, uDeflectV: 10, bFieldT: 4.8, bWidthM: 3.0, chargeC: 1, massKg: 1, compareMode: 'single' },
    },
    {
      id: 'dual-isotope-compare',
      name: '4. 异种比荷/同位素同屏分叉对比',
      description: '偏转电场出射轨迹与 q/m 无关（完全重合），进入磁场后因回旋半径 R = mv/(qB) 显著分叉！',
      params: { uAccelV: 18, uDeflectV: 12, bFieldT: 2.6, bWidthM: 3.2, chargeC: 1, massKg: 1, compareMode: 'isotope-2x' },
    },
  ],
  engine: {
    createInitialState,
    step: stepThreeStage,
    computeObservables,
    checkInvariants,
  },
  layers: [
    { id: 'fields', label: '三段场区与极板边界', defaultVisible: true },
    { id: 'circle-guide', label: '磁场回旋圆心与临界半径 R', defaultVisible: true },
    { id: 'trail', label: '粒子轨迹与同屏对比线', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'speed', label: '瞬时速率 v', unit: 'm/s', color: '#38bdf8' },
    { key: 'kineticEnergy', label: '动能 E_k', unit: 'J', color: '#fbbf24' },
    { key: 'y', label: '纵向坐标 y', unit: 'm', color: '#4ade80' },
  ],
  formatFormulas: (s) => {
    const a = s.analytics;
    const rText = Number.isFinite(a.cyclotronR) ? a.cyclotronR.toFixed(3) : '\\infty';
    return [
      {
        id: 'stage-1-accel',
        label: '加速初速度与偏转角正切',
        latex: 'v_0=\\sqrt{\\frac{2qU_1}{m}},\\quad \\tan\\theta=\\frac{U_2 L_2}{2dU_1}',
        substitutedLatex: `v_0=${a.v0.toFixed(2)}\\,\\mathrm{m/s},\\quad \\tan\\theta=${a.tanTheta.toFixed(3)}`,
      },
      {
        id: 'stage-3-cyclotron',
        label: '回旋半径与右边界相切临界 B_min',
        latex: 'R=\\frac{mv_1}{|qB|},\\quad B_{\\min}=\\frac{mv_1(1\\mp\\sin\\theta)}{|q|W_B}',
        substitutedLatex: `R=${rText}\\,\\mathrm{m},\\quad B_{\\min}=${a.bMinTangent.toFixed(6)}\\,\\mathrm{T}`,
      },
    ];
  },
  getControlHandles: (_s, p) => {
    const geom = getThreeStageGeometry(p);
    const origin = { x: geom.deflectEndX, y: 0 };
    const pos = { x: geom.bEndX, y: 0 };
    return [
      {
        id: 'b-width',
        label: `W_B=${p.bWidthM.toFixed(1)} m`,
        origin,
        position: pos,
        hitSegment: { from: origin, to: pos },
        handleKind: 'vector',
        requiredLayer: 'fields',
        color: '#38bdf8',
        showWhenIdle: true,
        onDrag: (wp): Record<string, ParamValue> => {
          if (!Number.isFinite(wp.x)) return {};
          const nextW = Math.max(1.0, Math.min(4.5, Math.round((wp.x - geom.deflectEndX) * 10) / 10));
          return { bWidthM: nextW };
        },
      },
    ];
  },
  getDirectScalarGroups: () => [
    { id: 'three-stage-voltages', label: '加速/偏转电压与磁感应强度', keys: ['uAccelV', 'uDeflectV', 'bFieldT', 'bWidthM'], position: { x: 1.2, y: 1.8 }, requiredLayer: 'fields' },
  ],
  exportDiagramIR: (s, p) => {
    const geom = getThreeStageGeometry(p);
    return {
      width: 900,
      height: 520,
      viewBox: { minX: geom.accelStartX - 0.5, maxX: geom.bEndX + 1, minY: -2.8, maxY: 2.8 },
      title: '加速电场 + 偏转电场 + 有界磁场三段拼接综合',
      primitives: [
        { kind: 'line', x1: geom.deflectStartX, y1: geom.plateHalfGap, x2: geom.deflectEndX, y2: geom.plateHalfGap },
        { kind: 'line', x1: geom.deflectStartX, y1: -geom.plateHalfGap, x2: geom.deflectEndX, y2: -geom.plateHalfGap },
        { kind: 'polyline', points: [{ x: geom.deflectEndX, y: -2 }, { x: geom.bEndX, y: -2 }, { x: geom.bEndX, y: 2 }, { x: geom.deflectEndX, y: 2 }], closed: true, dashed: true },
        { kind: 'polyline', points: s.trail.length >= 2 ? [...s.trail] : [{ x: geom.accelStartX, y: 0 }, { x: geom.deflectEndX, y: 0 }] },
        { kind: 'text', x: geom.deflectEndX + 0.5, y: 2.3, text: `R=${Number.isFinite(s.analytics.cyclotronR) ? s.analytics.cyclotronR.toFixed(2) : '∞'} m`, align: 'start' },
      ],
    };
  },
  renderCanvas: (ctx, s, p, vp) => {
    const geom = getThreeStageGeometry(p);
    const p0 = worldToScreen(geom.accelStartX, 0, vp);
    const p1 = worldToScreen(geom.deflectStartX, geom.plateHalfGap, vp);
    const p2 = worldToScreen(geom.deflectEndX, geom.plateHalfGap, vp);
    const p3 = worldToScreen(geom.deflectStartX, -geom.plateHalfGap, vp);
    const p4 = worldToScreen(geom.deflectEndX, -geom.plateHalfGap, vp);
    const b1 = worldToScreen(geom.deflectEndX, 2, vp);
    const b2 = worldToScreen(geom.bEndX, 2, vp);
    const b3 = worldToScreen(geom.bEndX, -2, vp);
    const b4 = worldToScreen(geom.deflectEndX, -2, vp);
    const pt = worldToScreen(s.x, s.y, vp);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.lineTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.moveTo(p3.x, p3.y);
    ctx.lineTo(p4.x, p4.y);
    ctx.moveTo(b1.x, b1.y);
    ctx.lineTo(b2.x, b2.y);
    ctx.lineTo(b3.x, b3.y);
    ctx.lineTo(b4.x, b4.y);
    ctx.closePath();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, 6, 0, Math.PI * 2);
    ctx.fill();
  },
});

export { getThreeStageGeometry, type ThreeStageComboParams, type ThreeStageComboState } from './engine.js';
export default threeStageComboFieldPlugin;
