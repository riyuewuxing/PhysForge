export type CurriculumTrack = 'textbook' | 'gaokao' | 'university';

export interface ModelTrackInfo {
  readonly track: CurriculumTrack;
  /** 1=必修一, 2=必修二, 3=必修三, 4=选必一, 5=选必二, 6=选必三, 9=综合/拓展 */
  readonly bookOrder: 1 | 2 | 3 | 4 | 5 | 6 | 9;
  readonly bookLabel: string;
  /** 章节排序号，如 4.6 表示第 4 章第 6 节 */
  readonly chapterOrder: number;
}

export const TRACK_LABELS: Readonly<Record<CurriculumTrack, string>> = {
  textbook: '同步新课',
  gaokao: '高考专题',
  university: '大学/强基',
};

const BOOK_META: Readonly<Record<1 | 2 | 3 | 4 | 5 | 6 | 9, string>> = {
  1: '必修第一册',
  2: '必修第二册',
  3: '必修第三册',
  4: '选择性必修一',
  5: '选择性必修二',
  6: '选择性必修三',
  9: '综合与拓展',
};

/**
 * 显式轨道与教材章节排序映射（零侵入现有 43 个插件的 meta 签名，确保 catalog.test.ts 1:1 严格通过）。
 * 所有后续以 `tb-b1-`..`tb-x3-` 或 `gk-` 命名的新模型也会按前缀自动归轨，无需重复修改老文件。
 */
const EXPLICIT_TRACK_MAP: Readonly<Record<string, ModelTrackInfo>> = {
  // === 同步新课（基础新授） ===
  'builder-mechanics-lab': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 8.5 },
  'tb-b1-kinematics-graphs': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 2.1 },
  'tb-b1-free-fall': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 2.4 },
  'tb-b1-hooke-spring': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 3.2 },
  'tb-b1-friction-transition': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 3.3 },
  'tb-b1-force-composition': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 3.4 },
  'tb-b1-galileo-incline': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.1 },
  'tb-b1-apparent-weight': { track: 'textbook', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.6 },

  'tb-b2-motion-composition': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 5.2 },
  'tb-b2-projectile-basic': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 5.3 },
  'tb-b2-circular-transmission': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 6.1 },
  'tb-b2-centripetal-banking': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 6.3 },
  'tb-b2-kepler-satellites': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 7.2 },
  'tb-b2-work-power-vehicle': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 8.2 },
  'tb-b2-energy-conservation': { track: 'textbook', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 8.4 },

  'tb-b3-electrostatic-induction': { track: 'textbook', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 9.1 },
  'tb-b3-potential-work': { track: 'textbook', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 10.2 },
  'tb-b3-meter-conversion': { track: 'textbook', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 11.4 },
  'tb-b3-closed-circuit-ui': { track: 'textbook', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 12.2 },
  'tb-b3-oersted-flux': { track: 'textbook', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 13.2 },

  'tb-x1-impulse-momentum': { track: 'textbook', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 1.2 },
  'tb-x1-spring-oscillator': { track: 'textbook', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 2.1 },
  'tb-x1-wave-formation': { track: 'textbook', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 3.1 },
  'tb-x1-polarization-fiber': { track: 'textbook', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 4.5 },

  'tb-x2-ampere-force': { track: 'textbook', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.1 },
  'tb-x2-lenz-law': { track: 'textbook', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 2.1 },
  'tb-x2-self-inductance': { track: 'textbook', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 2.4 },
  'tb-x2-inductor-capacitor-ac': { track: 'textbook', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 3.5 },
  'tb-x2-sensors-lab': { track: 'textbook', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 5.1 },

  'tb-x3-oil-film-molecular-force': { track: 'textbook', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 1.3 },
  'tb-x3-boyle-gas-basic': { track: 'textbook', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 2.2 },
  'tb-x3-blackbody-debroglie': { track: 'textbook', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 4.1 },
  'tb-x3-nuclear-fission-fusion': { track: 'textbook', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 5.4 },

  // === 大学 / 强基拓展 ===
  'builder-custom-ode-lab': { track: 'university', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 90.1 },
  'comp-rigid-rolling-slip': { track: 'university', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 90.2 },
  'comp-chaos-normal-coriolis': { track: 'university', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 90.3 },
  'comp-relativity-quantum-tunneling': { track: 'university', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 90.4 },

  // === 高考专题（存量一轮/压轴母题） ===
  'mech-kinematics-chase': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 2.4 },
  'mech-dynamic-equilibrium': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 3.4 },
  'exp-mechanics-error-lab': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.2 },
  'mech-block-conveyor': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.5 },
  'mech-spring-separation': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.6 },
  'mech-constrained-velocity': { track: 'gaokao', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 5.2 },
  'mech-projectile-coupling': { track: 'gaokao', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 5.3 },
  'mech-conical-turntable': { track: 'gaokao', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 6.3 },
  'mech-vertical-circular': { track: 'gaokao', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 6.4 },
  'astro-orbital-mechanics': { track: 'gaokao', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 7.3 },
  'stse-gravity-assist-rendezvous': { track: 'gaokao', bookOrder: 2, bookLabel: BOOK_META[2], chapterOrder: 7.5 },
  'em-electrostatic-field': { track: 'gaokao', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 10.1 },
  'em-capacitor-millikan': { track: 'gaokao', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 10.4 },
  'em-ac-field-oscilloscope': { track: 'gaokao', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 10.5 },
  'exp-electrical-error-lab': { track: 'gaokao', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 11.5 },
  'builder-circuit-mna': { track: 'gaokao', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 12.2 },
  'mech-collision-recoil': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 1.3 },
  'mech-shm-resonance': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 2.5 },
  'wave-vibration-coupling': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 3.3 },
  'wave-2d-ripple-fdtd': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 3.4 },
  'builder-optics-ray': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 4.2 },
  'optics-wave-interference': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 4.5 },
  'em-3d-magnetic-fields': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.1 },
  'builder-composite-em-field': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.3 },
  'stse-em-devices-suite': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.4 },
  'stse-tokamak-magnetic-mirror': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.5 },
  'em-induction-double-rod': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 2.3 },
  'em-wireframe-rotation': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 2.4 },
  'em-eddy-vortex-field': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 2.5 },
  'stse-em-launch-regen-brake': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 2.6 },
  'em-ac-generator-rms': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 3.2 },
  'em-transformer-grid': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 3.4 },
  'em-lc-rlc-oscillation': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 4.2 },
  'thermo-cycles-kinetic-md': { track: 'gaokao', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 1.4 },
  'thermo-piston-gas-laws': { track: 'gaokao', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 2.3 },
  'modern-photoelectric-compton': { track: 'gaokao', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 4.2 },
  'modern-rutherford-bohr': { track: 'gaokao', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 4.4 },
  'modern-nuclear-recoil-decay': { track: 'gaokao', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 5.3 },

  // === 第二阶段高考专题补缺 6 模型 ===
  'gk-mech-incline-pulley-system': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.4 },
  'gk-em-dynamic-circuit-bridge': { track: 'gaokao', bookOrder: 3, bookLabel: BOOK_META[3], chapterOrder: 12.3 },
  'gk-mech-bullet-block-momentum': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 1.4 },
  'gk-optics-thin-lens-mirror-combo': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 4.3 },
  'gk-em-particle-magnetic-boundary': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.2 },
  'gk-thermo-pv-cycle-work': { track: 'gaokao', bookOrder: 6, bookLabel: BOOK_META[6], chapterOrder: 3.2 },
  // === V5.0 新增 3 台高考高频压轴空白模型（声明式矢量 SVG 底座） ===
  'gk-mech-instant-cut-acceleration': { track: 'gaokao', bookOrder: 1, bookLabel: BOOK_META[1], chapterOrder: 4.35 },
  'gk-em-three-stage-combo-field': { track: 'gaokao', bookOrder: 5, bookLabel: BOOK_META[5], chapterOrder: 1.25 },
  'gk-mech-collision-spring-energy': { track: 'gaokao', bookOrder: 4, bookLabel: BOOK_META[4], chapterOrder: 1.5 },
  // === V6.0 新增 7 个原生教学实验底座 ===
  'junior-lever-balance': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.1 },
  'junior-pulley-system': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.2 },
  'junior-buoyancy-archimedes': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.3 },
  'junior-liquid-pressure': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.4 },
  'junior-plane-mirror': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.5 },
  'junior-series-parallel': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.6 },
  'junior-ohms-law': { track: 'textbook', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 10.7 },
  'comp-spring-dangle-stick': { track: 'university', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 90.5 },
  'comp-three-body-gravity': { track: 'university', bookOrder: 9, bookLabel: BOOK_META[9], chapterOrder: 90.6 },
};

function inferBookOrder(textbookRef: string, id: string): 1 | 2 | 3 | 4 | 5 | 6 | 9 {
  if (id.startsWith('tb-b1-') || textbookRef.includes('必修第一册')) return 1;
  if (id.startsWith('tb-b2-') || textbookRef.includes('必修第二册')) return 2;
  if (id.startsWith('tb-b3-') || textbookRef.includes('必修第三册')) return 3;
  if (id.startsWith('tb-x1-') || textbookRef.includes('选择性必修一')) return 4;
  if (id.startsWith('tb-x2-') || textbookRef.includes('选择性必修二')) return 5;
  if (id.startsWith('tb-x3-') || textbookRef.includes('选择性必修三')) return 6;
  return 9;
}

export function getModelTrackInfo(meta: {
  readonly id: string;
  readonly textbookRef: string;
  readonly difficulty: string;
}): ModelTrackInfo {
  const explicit = EXPLICIT_TRACK_MAP[meta.id];
  if (explicit) return explicit;
  const bookOrder = inferBookOrder(meta.textbookRef, meta.id);
  const track: CurriculumTrack =
    meta.id.startsWith('tb-') || meta.difficulty === '基础新授'
      ? 'textbook'
      : meta.id.startsWith('comp-') || meta.id === 'builder-custom-ode-lab'
        ? 'university'
        : 'gaokao';
  return {
    track,
    bookOrder,
    bookLabel: BOOK_META[bookOrder],
    chapterOrder: 50,
  };
}
