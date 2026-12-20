import type { ExternalSourceId } from './types.js';

export interface NativeOverrideRecord {
  readonly nativeId: string;
  readonly externalId: string;
  readonly source: ExternalSourceId;
  readonly reason: string;
}

/**
 * PhysForge V5 exact override map: 33 native models are superseded by mature HTML5
 * open-source simulations in default catalog & Ctrl+K views (zero duplicates).
 *
 * The underlying `simulations/<id>/` modules are intentionally retained for:
 * - 45 teaching pack quantitative verifications (`verify:packs`)
 * - explicit `?model=<id>` compatibility & shell parity gates
 * - one-click offline fallback when an external iframe times out (> 12s)
 *
 * Note: `tb-x1-polarization-fiber` is intentionally NOT overridden because it covers
 * light polarization & Malus's law, which Ray Optics does not simulate.
 * 33 overridden + 48 retained = 81 total native models.
 */
export const NATIVE_OVERRIDE_RECORDS: readonly NativeOverrideRecord[] = [
  // === Ray Optics 中文 (2) ===
  {
    nativeId: 'builder-optics-ray',
    externalId: 'ext:ray-optics:sandbox',
    source: 'ray-optics',
    reason: '自由几何光学建模器',
  },
  {
    nativeId: 'gk-optics-thin-lens-mirror-combo',
    externalId: 'ext:ray-optics:thin-lens-combo',
    source: 'ray-optics',
    reason: '薄透镜/镜面组合与全反射',
  },

  // === Falstad JS (5) ===
  {
    nativeId: 'wave-2d-ripple-fdtd',
    externalId: 'ext:falstad:ripple',
    source: 'falstad',
    reason: '2D 水波衍射/折射/干涉池',
  },
  {
    nativeId: 'builder-circuit-mna',
    externalId: 'ext:falstad:circuit-workbench',
    source: 'falstad',
    reason: '自由拓扑直流/非线性电路',
  },
  {
    nativeId: 'gk-em-dynamic-circuit-bridge',
    externalId: 'ext:falstad:circuit-bridge',
    source: 'falstad',
    reason: '直流/含容惠斯通电桥',
  },
  {
    nativeId: 'em-lc-rlc-oscillation',
    externalId: 'ext:falstad:circuit-rlc',
    source: 'falstad',
    reason: 'LC 电磁振荡与 RLC 串联谐振',
  },
  {
    nativeId: 'tb-x2-self-inductance',
    externalId: 'ext:falstad:circuit-inductor-kick',
    source: 'falstad',
    reason: '通电/断电自感闪亮实验',
  },

  // === PhET 中文 (22) ===
  {
    nativeId: 'tb-b3-closed-circuit-ui',
    externalId: 'ext:phet:circuit-construction-kit-dc',
    source: 'phet',
    reason: '闭合电路与直流电路组建',
  },
  {
    nativeId: 'tb-x2-inductor-capacitor-ac',
    externalId: 'ext:phet:circuit-construction-kit-ac-virtual-lab',
    source: 'phet',
    reason: '交流电路感抗/容抗实验',
  },
  {
    nativeId: 'tb-b1-hooke-spring',
    externalId: 'ext:phet:hookes-law',
    source: 'phet',
    reason: '胡克定律与弹簧串并联',
  },
  {
    nativeId: 'tb-b1-friction-transition',
    externalId: 'ext:phet:forces-and-motion-basics',
    source: 'phet',
    reason: '静摩擦与滑动摩擦受力加速',
  },
  {
    nativeId: 'tb-b1-force-composition',
    externalId: 'ext:phet:vector-addition',
    source: 'phet',
    reason: '力的合成与分解矢量运算',
  },
  {
    nativeId: 'tb-b2-projectile-basic',
    externalId: 'ext:phet:projectile-motion',
    source: 'phet',
    reason: '平抛/斜抛运动规律',
  },
  {
    nativeId: 'tb-b2-kepler-satellites',
    externalId: 'ext:phet:keplers-laws',
    source: 'phet',
    reason: '开普勒三定律与轨道',
  },
  {
    nativeId: 'tb-b2-energy-conservation',
    externalId: 'ext:phet:energy-skate-park',
    source: 'phet',
    reason: '机械能守恒与能量转化',
  },
  {
    nativeId: 'mech-collision-recoil',
    externalId: 'ext:phet:collision-lab',
    source: 'phet',
    reason: '1D/2D 碰撞与动量守恒',
  },
  {
    nativeId: 'tb-x1-spring-oscillator',
    externalId: 'ext:phet:masses-and-springs',
    source: 'phet',
    reason: '简谐运动与弹簧振子',
  },
  {
    nativeId: 'mech-shm-resonance',
    externalId: 'ext:phet:pendulum-lab',
    source: 'phet',
    reason: '单摆、大摆角与阻尼振动',
  },
  {
    nativeId: 'tb-x1-wave-formation',
    externalId: 'ext:phet:wave-on-a-string',
    source: 'phet',
    reason: '横波形成机制与绳波',
  },
  {
    nativeId: 'em-electrostatic-field',
    externalId: 'ext:phet:charges-and-fields',
    source: 'phet',
    reason: '多点电荷静电场与等势面',
  },
  {
    nativeId: 'tb-b3-electrostatic-induction',
    externalId: 'ext:phet:balloons-and-static-electricity',
    source: 'phet',
    reason: '摩擦起电与静电感应',
  },
  {
    nativeId: 'tb-b3-potential-work',
    externalId: 'ext:phet:coulombs-law',
    source: 'phet',
    reason: '库仑定律与静电力交互',
  },
  {
    nativeId: 'tb-b3-oersted-flux',
    externalId: 'ext:phet:magnets-and-electromagnets',
    source: 'phet',
    reason: '磁铁、磁感线与电磁铁',
  },
  {
    nativeId: 'tb-x2-lenz-law',
    externalId: 'ext:phet:faradays-electromagnetic-lab',
    source: 'phet',
    reason: '法拉第电磁感应与楞次定律',
  },
  {
    nativeId: 'thermo-cycles-kinetic-md',
    externalId: 'ext:phet:gas-properties',
    source: 'phet',
    reason: '分子动理论微观碰撞盒',
  },
  {
    nativeId: 'tb-x3-boyle-gas-basic',
    externalId: 'ext:phet:gases-intro',
    source: 'phet',
    reason: '玻意耳定律与理想气体基础',
  },
  {
    nativeId: 'tb-x3-oil-film-molecular-force',
    externalId: 'ext:phet:atomic-interactions',
    source: 'phet',
    reason: '分子力与分子势能曲线',
  },
  {
    nativeId: 'modern-rutherford-bohr',
    externalId: 'ext:phet:rutherford-scattering',
    source: 'phet',
    reason: '卢瑟福散射（关联氢原子模型）',
  },
  {
    nativeId: 'tb-x3-blackbody-debroglie',
    externalId: 'ext:phet:blackbody-spectrum',
    source: 'phet',
    reason: '黑体辐射光谱规律',
  },

  // === MyPhysicsLab (4) ===
  {
    nativeId: 'builder-mechanics-lab',
    externalId: 'ext:myphysicslab:engine2D-collision',
    source: 'myphysicslab',
    reason: '2D 多刚体碰撞约束实验',
  },
  {
    nativeId: 'comp-chaos-normal-coriolis',
    externalId: 'ext:myphysicslab:pendulum-double-pendulum',
    source: 'myphysicslab',
    reason: '混沌双摆与耦合非线性动力学',
  },
  {
    nativeId: 'comp-rigid-rolling-slip',
    externalId: 'ext:myphysicslab:roller-rigid-body-roller',
    source: 'myphysicslab',
    reason: '刚体滚动与轨道动力学',
  },
  {
    nativeId: 'tb-b1-galileo-incline',
    externalId: 'ext:myphysicslab:roller-roller-single',
    source: 'myphysicslab',
    reason: '理想轨道与斜面重力下滑',
  },
];

export const NATIVE_OVERRIDE_MAP: Readonly<Record<string, string>> = Object.fromEntries(
  NATIVE_OVERRIDE_RECORDS.map((record) => [record.nativeId, record.externalId])
);

export const OVERRIDDEN_NATIVE_COUNT = NATIVE_OVERRIDE_RECORDS.length;

export function getOverridingExternalSimId(nativeId: string): string | undefined {
  return NATIVE_OVERRIDE_MAP[nativeId];
}

export function isNativeOverridden(nativeId: string): boolean {
  return Object.prototype.hasOwnProperty.call(NATIVE_OVERRIDE_MAP, nativeId);
}

export function getReplacedNativeIdsForExternal(externalId: string): readonly string[] {
  return NATIVE_OVERRIDE_RECORDS.filter((r) => r.externalId === externalId).map((r) => r.nativeId);
}
