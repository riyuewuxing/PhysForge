import { defineSimulationPlugin, worldToScreen, type ParamFieldSpec, type ParamValue } from '@physforge/sim-sdk';
import { CLASSROOM_GRAVITY as g } from '@physforge/physics-core';
import {
  BLOCK_WIDTH,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepCollisionSpring,
  WALL_X,
  type CollisionSpringMode,
  type CollisionSpringParams,
  type CollisionSpringState,
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<CollisionSpringParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '碰撞弹簧模型',
    options: [
      { label: '弹性自由双滑块（动量+能量守恒）', value: 'elastic-free' },
      { label: '靠墙弹簧反弹（离墙后动量守恒）', value: 'wall-spring-rebound' },
      { label: '共速锁扣粘连（非弹性对比）', value: 'inelastic-stick' },
      { label: '轻重比反弹（m₁ < m₂）', value: 'mass-ratio-rebound' },
    ] satisfies { label: string; value: CollisionSpringMode }[],
    defaultValue: 'elastic-free',
  },
  { key: 'm1', kind: 'number', label: '滑块 A 质量 m₁', unit: 'kg', min: 0.5, max: 8, step: 0.5, defaultValue: 2 },
  { key: 'm2', kind: 'number', label: '滑块 B 质量 m₂', unit: 'kg', min: 0.5, max: 8, step: 0.5, defaultValue: 4 },
  { key: 'v10', kind: 'number', label: '滑块 A 初速 v₁₀', unit: 'm/s', min: 1, max: 8, step: 0.5, defaultValue: 6 },
  { key: 'v20', kind: 'number', label: '滑块 B 初速 v₂₀', unit: 'm/s', min: -3, max: 4, step: 0.5, defaultValue: 0 },
  { key: 'stiffnessK', kind: 'number', label: '弹簧劲度系数 k', unit: 'N/m', min: 20, max: 140, step: 5, defaultValue: 60 },
  { key: 'springRestLength', kind: 'number', label: '弹簧原长 L₀', unit: 'm', min: 1.0, max: 2.2, step: 0.1, defaultValue: 1.6 },
];

export const collisionSpringEnergyPlugin = defineSimulationPlugin<CollisionSpringParams, CollisionSpringState>({
  meta: {
    id: 'gk-mech-collision-spring-energy',
    title: '碰撞 + 弹簧压缩最大弹性势能与动量能量综合',
    textbookRef: '人教版 选择性必修一 第一章 高考动量压轴专题',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0',
  },
  paramSchema,
  presets: [
    {
      id: 'elastic-free-epmax',
      name: '1. A 撞静止 B（共速最大弹性势能）',
      description: '全过程动量与机械能双守恒，精确捕获碰触、共速最大压缩 E_p,max 与分离三大临界！',
      params: { mode: 'elastic-free', m1: 2, m2: 4, v10: 6, v20: 0, stiffnessK: 60, springRestLength: 1.6 },
    },
    {
      id: 'wall-spring-rebound',
      name: '2. 靠墙弹簧双滑块反弹（离墙转折）',
      description: 'B 离墙前墙给向左冲量动量不守恒；离墙瞬间后系统动量严格守恒！',
      params: { mode: 'wall-spring-rebound', m1: 2, m2: 2, v10: 4, v20: 0, stiffnessK: 50, springRestLength: 1.6 },
    },
    {
      id: 'inelastic-stick-compare',
      name: '3. 共速粘连对比（动能损失量化）',
      description: '共速瞬间发生完全非弹性锁扣，直观量化与弹性碰撞的能量分配差异。',
      params: { mode: 'inelastic-stick', m1: 2, m2: 4, v10: 6, v20: 0, stiffnessK: 60, springRestLength: 1.6 },
    },
    {
      id: 'light-hits-heavy-rebound',
      name: '4. 小撞大反向弹回 (m₁ = 1 kg, m₂ = 4 kg)',
      description: '调节质量比直观观察轻球 A 碰后反向弹回、重球 B 获得较小速度。',
      params: { mode: 'mass-ratio-rebound', m1: 1, m2: 4, v10: 6, v20: 0, stiffnessK: 60, springRestLength: 1.6 },
    },
  ],
  engine: {
    createInitialState,
    step: stepCollisionSpring,
    computeObservables,
    checkInvariants,
  },
  layers: [
    { id: 'track', label: '光滑轨道与刚性墙体', defaultVisible: true },
    { id: 'energy-bars', label: 'E_k1 / E_k2 / E_p 实时能量柱', defaultVisible: true },
    { id: 'vectors', label: '速度矢量与临界标注', defaultVisible: true },
  ],
  telemetryChannels: [
    { key: 'v1', label: 'v₁', unit: 'm/s', color: '#38bdf8' },
    { key: 'v2', label: 'v₂', unit: 'm/s', color: '#fbbf24' },
    { key: 'ep', label: 'E_p', unit: 'J', color: '#fb7185' },
  ],
  formatFormulas: (s) => [
    {
      id: 'spring-ep-max',
      label: '共速最大弹性势能',
      latex: 'E_{p,\\max}=\\frac{1}{2}\\frac{m_1 m_2}{m_1+m_2}(v_{10}-v_{20})^2',
      substitutedLatex: `E_{p,\\max}=${s.epAnalyticMax.toFixed(2)}\\,\\mathrm{J},\\quad E_{p,\\text{live}}=${s.ep.toFixed(2)}\\,\\mathrm{J}`,
    },
    {
      id: 'momentum-conservation',
      label: '系统动量与机械能',
      latex: 'p=m_1v_1+m_2v_2,\\quad E=E_{k1}+E_{k2}+E_p',
      substitutedLatex: `p=${s.momentum.toFixed(2)}\\,\\mathrm{kg\\cdot m/s},\\quad E=${s.totalEnergy.toFixed(2)}\\,\\mathrm{J}`,
    },
  ],
  getControlHandles: (s, p) => {
    const origin = { x: s.x1, y: 0.9 };
    const pos = { x: s.x1 + Math.max(0.3, p.v10 * 0.25), y: 0.9 };
    return [
      {
        id: 'v10',
        label: `v₁₀=${p.v10.toFixed(1)} m/s`,
        origin,
        position: pos,
        hitSegment: { from: origin, to: pos },
        handleKind: 'vector',
        requiredLayer: 'vectors',
        color: '#38bdf8',
        showWhenIdle: true,
        onDrag: (wp): Record<string, ParamValue> => {
          if (!Number.isFinite(wp.x)) return {};
          const v = Math.max(1, Math.min(8, Math.round(((wp.x - origin.x) / 0.25) * 2) / 2));
          return { v10: v };
        },
      },
    ];
  },
  getDirectScalarGroups: () => [
    { id: 'col-spring-params', label: '滑块质量与弹簧劲度系数', keys: ['m1', 'm2', 'stiffnessK', 'springRestLength'], position: { x: 0, y: 1.5 }, requiredLayer: 'track' },
  ],
  getForceVectors: (s, p) => [
    { id: 'weight-a', label: 'm₁g', origin: { x: s.x1, y: 0.34 }, force: { x: 0, y: -p.m1 * g }, color: '#fbbf24', unit: 'N' },
    { id: 'normal-a', label: 'N₁', origin: { x: s.x1, y: 0.34 }, force: { x: 0, y: p.m1 * g }, color: '#38bdf8', unit: 'N' },
    { id: 'spring-on-a', label: 'F弹', origin: { x: s.x1, y: 0.34 }, force: { x: -s.springForce, y: 0 }, color: '#fb7185', unit: 'N' },
    { id: 'spring-on-b', label: 'F弹', origin: { x: s.x2, y: 0.34 }, force: { x: s.springForce, y: 0 }, color: '#fb7185', unit: 'N' },
  ],
  exportDiagramIR: (s, p) => ({
    width: 900,
    height: 520,
    viewBox: { minX: -3.5, maxX: 4.5, minY: -1.5, maxY: 2.5 },
    title: '碰撞 + 弹簧压缩最大弹性势能与动量能量综合',
    primitives: [
      { kind: 'line', x1: -3.2, y1: 0, x2: 4.2, y2: 0 },
      { kind: 'block', cx: s.x1, cy: 0.34, width: BLOCK_WIDTH, height: 0.68, label: `A (${p.m1}kg)` },
      { kind: 'block', cx: s.x2, cy: 0.34, width: BLOCK_WIDTH, height: 0.68, label: `B (${p.m2}kg)` },
      { kind: 'text', x: 0, y: 1.8, text: `Ep,max=${s.epAnalyticMax.toFixed(2)} J`, align: 'middle' },
    ],
  }),
  renderCanvas: (ctx, s, p, vp) => {
    const a = worldToScreen(s.x1, 0.34, vp);
    const b = worldToScreen(s.x2, 0.34, vp);
    const aTop = worldToScreen(s.x1, 0.68, vp);
    const bTop = worldToScreen(s.x2, 0.68, vp);
    const l = worldToScreen(-3.2, 0, vp);
    const r = worldToScreen(p.mode === 'wall-spring-rebound' ? WALL_X : 4.2, 0, vp);
    const spL = worldToScreen(s.x1 + BLOCK_WIDTH * 0.5, 0.34, vp);
    const spR = worldToScreen(s.x2 - BLOCK_WIDTH * 0.5, 0.34, vp);
    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(l.x, l.y);
    ctx.lineTo(r.x, r.y);
    ctx.moveTo(spL.x, spL.y);
    ctx.lineTo(spR.x, spR.y);
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(aTop.x, aTop.y);
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(bTop.x, bTop.y);
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(a.x - 18, a.y - 16, 36, 32);
    ctx.fillStyle = '#fbbf24';
    ctx.fillRect(b.x - 18, b.y - 16, 36, 32);
    ctx.fillStyle = '#f8fafc';
    ctx.fillText(`v1=${s.v1.toFixed(1)}`, aTop.x, aTop.y);
    ctx.fillText(`v2=${s.v2.toFixed(1)}`, bTop.x, bTop.y);
  },
});

export { BLOCK_WIDTH, WALL_X, type CollisionSpringParams, type CollisionSpringState } from './engine.js';
export default collisionSpringEnergyPlugin;
