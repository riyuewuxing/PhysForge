import { defineSimulationPlugin, worldToScreen, type ParamFieldSpec, type ParamValue } from '@physforge/sim-sdk';
import { CLASSROOM_GRAVITY as g } from '@physforge/physics-core';
import {
  applyInstantCutAction,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepInstantCut,
  type InstantCutParams,
  type InstantCutState,
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<InstantCutParams>[] = [
  {
    key: 'scenario',
    kind: 'select',
    label: '剪断构型',
    options: [
      { label: '竖直：上弹簧下轻绳', value: 'vertical-spring-top-rope-bottom' },
      { label: '竖直：上轻绳下弹簧', value: 'vertical-rope-top-spring-bottom' },
      { label: '斜面：弹簧—A—轻绳—B', value: 'incline-spring-block-rope' },
      { label: '倾斜双约束悬球', value: 'tilted-dual-hang' },
    ],
    defaultValue: 'vertical-rope-top-spring-bottom',
  },
  {
    key: 'cutTarget',
    kind: 'select',
    label: '剪断目标 / 左悬约束',
    options: [
      { label: '剪断轻绳（保留弹簧）', value: 'rope' },
      { label: '剪断弹簧 / 切换左轻绳', value: 'spring' },
    ],
    defaultValue: 'rope',
  },
  {
    key: 'isCut',
    kind: 'boolean',
    label: '已剪断状态 (t ≥ 0⁺)',
    defaultValue: false,
  },
  {
    key: 'massA',
    kind: 'number',
    label: '物体 A 质量 m_A',
    unit: 'kg',
    min: 0.5,
    max: 6,
    step: 0.5,
    defaultValue: 2,
  },
  {
    key: 'massB',
    kind: 'number',
    label: '物体 B 质量 m_B',
    unit: 'kg',
    min: 0.5,
    max: 6,
    step: 0.5,
    defaultValue: 2,
  },
  {
    key: 'stiffnessK',
    kind: 'number',
    label: '弹簧劲度系数 k',
    unit: 'N/m',
    min: 20,
    max: 160,
    step: 5,
    defaultValue: 60,
  },
  {
    key: 'angleDeg',
    kind: 'number',
    label: '倾角 θ（斜面/悬球）',
    unit: '°',
    min: 15,
    max: 60,
    step: 1,
    defaultValue: 30,
  },
];

export const instantCutAccelerationPlugin = defineSimulationPlugin<InstantCutParams, InstantCutState>({
  meta: {
    id: 'gk-mech-instant-cut-acceleration',
    title: '轻绳/轻杆/轻弹簧剪断瞬间加速度突变对比',
    textbookRef: '人教版 必修第一册 第四章 高考压轴专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },
  paramSchema,
  presets: [
    {
      id: 'spring-top-rope-bottom',
      name: '1. 上弹簧下轻绳（剪断下绳）',
      description: '弹簧弹力不突变、下绳张力突变为 0：a_A = +(m_B/m_A)g，a_B = −g。',
      params: { scenario: 'vertical-spring-top-rope-bottom', cutTarget: 'rope', massA: 2, massB: 2, stiffnessK: 60, angleDeg: 30, isCut: false },
    },
    {
      id: 'rope-top-spring-bottom',
      name: '2. 上轻绳下弹簧（剪断上绳）',
      description: '高考第一高频母题：剪断上绳瞬间 a_A = −(m_A+m_B)g/m_A，下方 B 球加速度仍为 0！',
      params: { scenario: 'vertical-rope-top-spring-bottom', cutTarget: 'rope', massA: 2, massB: 2, stiffnessK: 60, angleDeg: 30, isCut: false },
    },
    {
      id: 'incline-spring-block-rope',
      name: '3. 斜面弹簧—A—轻绳—B（剪断绳）',
      description: '光滑斜面上下两物体通过轻绳相连，剪断瞬间 A 向上突变加速度 +(m_B/m_A)g sinθ。',
      params: { scenario: 'incline-spring-block-rope', cutTarget: 'rope', massA: 2, massB: 3, stiffnessK: 60, angleDeg: 30, isCut: false },
    },
    {
      id: 'tilted-dual-hang-compare',
      name: '4. 倾斜悬球剪断水平绳（弹簧 g tanθ）',
      description: '左侧为轻弹簧时剪断水平绳瞬间合力水平向左 |a| = g tanθ；切为轻绳则为 g sinθ。',
      params: { scenario: 'tilted-dual-hang', cutTarget: 'rope', massA: 2, massB: 2, stiffnessK: 60, angleDeg: 37, isCut: false },
    },
  ],
  engine: {
    createInitialState,
    step: stepInstantCut,
    computeObservables,
    checkInvariants,
  },
  actions: [
    {
      id: 'cut',
      label: '剪断瞬间',
      variant: 'danger',
      description: '在当前时刻施加剪断突变（保持位置、速度与弹簧形变连续，不重置时间）',
    },
  ],
  applyAction: applyInstantCutAction,
  layers: [
    { id: 'apparatus', label: '轻绳/弹簧装置本体', defaultVisible: true },
    { id: 'compare-card', label: 't=0⁻ / t=0⁺ 瞬时对比', defaultVisible: true },
    { id: 'vectors', label: '实时力与加速度矢量', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'aACurrent', label: 'a_A', unit: 'm/s²', color: '#38bdf8' },
    { key: 'aBCurrent', label: 'a_B', unit: 'm/s²', color: '#fbbf24' },
    { key: 'springForce', label: 'F_弹', unit: 'N', color: '#fb7185' },
  ],
  formatFormulas: (s, p) => {
    const f = (v: number) => v.toFixed(2);
    const rule =
      p.scenario === 'vertical-rope-top-spring-bottom' && p.cutTarget === 'rope'
        ? 'a_A(0^+)=-\\frac{m_A+m_B}{m_A}g,\\quad a_B(0^+)=0'
        : p.scenario === 'vertical-spring-top-rope-bottom' && p.cutTarget === 'rope'
          ? 'a_A(0^+)=+\\frac{m_B}{m_A}g,\\quad a_B(0^+)=-g'
          : p.scenario === 'incline-spring-block-rope' && p.cutTarget === 'rope'
            ? 'a_A(0^+)=+\\frac{m_B}{m_A}g\\sin\\theta,\\quad a_B(0^+)=-g\\sin\\theta'
            : p.cutTarget === 'rope'
              ? '|a(0^+)|=g\\tan\\theta'
              : '|a(0^+)|=g\\sin\\theta';
    return [
      {
        id: 'cut-jump-law',
        label: '剪断瞬间加速度突变规律',
        latex: rule,
        substitutedLatex: `a_A(0^+)=${f(s.aAPlus)}\\,\\mathrm{m/s^2},\\quad a_B(0^+)=${f(s.aBPlus)}\\,\\mathrm{m/s^2}`,
      },
      {
        id: 'cut-force-compare',
        label: 't = 0⁻ → 0⁺ 张力与弹力对比',
        latex: 'F_{\\text{弹}}(0^+)=F_{\\text{弹}}(0^-),\\quad T_{\\text{绳}}(0^+)=0',
        substitutedLatex: `F_{\\text{弹}}=${f(s.springForce)}\\,\\mathrm{N},\\quad T_{\\text{绳}}=${f(s.ropeTension)}\\,\\mathrm{N}`,
      },
    ];
  },
  getControlHandles: (s, p) => {
    const aOrigin = { x: -0.6, y: 0.75 + Math.max(-2, Math.min(1, s.yA)) };
    const aTip = { x: -0.6 + Math.max(0.4, p.massA * 0.25), y: aOrigin.y };
    const kOrigin = { x: 0.4, y: 1.6 };
    const kTip = { x: 0.4, y: 1.6 - Math.max(0.3, p.stiffnessK / 120) };
    return [
      {
        id: 'mass-a',
        label: `m_A=${p.massA.toFixed(1)} kg`,
        origin: aOrigin,
        position: aTip,
        hitSegment: { from: aOrigin, to: aTip },
        handleKind: 'vector',
        requiredLayer: 'apparatus',
        color: '#38bdf8',
        showWhenIdle: true,
        onDrag: (wp): Record<string, ParamValue> => {
          if (!Number.isFinite(wp.x)) return {};
          const m = Math.max(0.5, Math.min(6, Math.round(((wp.x - aOrigin.x) / 0.25) * 2) / 2));
          return { massA: m };
        },
      },
      {
        id: 'stiffness-k',
        label: `k=${p.stiffnessK.toFixed(0)} N/m`,
        origin: kOrigin,
        position: kTip,
        hitSegment: { from: kOrigin, to: kTip },
        handleKind: 'vector',
        requiredLayer: 'apparatus',
        color: '#fbbf24',
        showWhenIdle: true,
        onDrag: (wp): Record<string, ParamValue> => {
          if (!Number.isFinite(wp.y)) return {};
          const k = Math.max(20, Math.min(160, Math.round((kOrigin.y - wp.y) * 120 / 5) * 5));
          return { stiffnessK: k };
        },
      },
    ];
  },
  getDirectScalarGroups: () => [
    { id: 'cut-masses', label: 'A/B 质量与劲度系数', keys: ['massA', 'massB', 'stiffnessK'], position: { x: 1.2, y: 1.2 }, requiredLayer: 'apparatus' },
  ],
  getForceVectors: (s, p) => [
    { id: 'weight-a', label: 'm_Ag', origin: { x: -0.6, y: 0.75 + s.yA }, force: { x: 0, y: -p.massA * g }, color: '#fb7185', unit: 'N' },
    { id: 'spring-force', label: 'F弹', origin: { x: -0.6, y: 0.75 + s.yA }, force: { x: 0, y: s.springForce }, color: '#38bdf8', unit: 'N' },
  ],
  exportDiagramIR: (s, p) => ({
    width: 900,
    height: 520,
    viewBox: { minX: -3, maxX: 3, minY: -3, maxY: 3 },
    title: '轻绳/轻杆/轻弹簧剪断瞬间加速度突变对比',
    primitives: [
      { kind: 'line', x1: -1.6, y1: 2.2, x2: 0.4, y2: 2.2 },
      { kind: 'block', cx: -0.6, cy: 0.75 + s.yA, width: 0.8, height: 0.6, label: `A (${p.massA}kg)` },
      { kind: 'block', cx: -0.6, cy: -0.95 + s.yB, width: 0.8, height: 0.6, label: `B (${p.massB}kg)` },
      { kind: 'text', x: 1.2, y: 0.8, text: `aA(0+)=${s.aAPlus.toFixed(2)} m/s²`, align: 'start' },
      { kind: 'text', x: 1.2, y: 0.2, text: `aB(0+)=${s.aBPlus.toFixed(2)} m/s²`, align: 'start' },
    ],
  }),
  renderCanvas: (ctx, s, p, vp) => {
    const a = worldToScreen(-0.6, 0.75 + s.yA, vp);
    const b = worldToScreen(-0.6, -0.95 + s.yB, vp);
    const c = worldToScreen(-0.6, 2.2, vp);
    const cl = worldToScreen(-1.6, 2.2, vp);
    const cr = worldToScreen(0.4, 2.2, vp);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cl.x, cl.y);
    ctx.lineTo(cr.x, cr.y);
    ctx.moveTo(c.x, c.y);
    ctx.lineTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(a.x - 20, a.y - 16, 40, 32);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(b.x - 20, b.y - 16, 40, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`mA=${p.massA}kg`, a.x, a.y);
    ctx.fillText(`mB=${p.massB}kg`, b.x, b.y);
    ctx.fillText(`aA(0+)=${s.aAPlus.toFixed(1)}`, cr.x, a.y);
    ctx.fillText(`aB(0+)=${s.aBPlus.toFixed(1)}`, cr.x, b.y);
  },
});

export type { InstantCutParams, InstantCutState } from './engine.js';
export default instantCutAccelerationPlugin;
