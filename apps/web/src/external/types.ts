export type EducationStage = 'junior' | 'textbook' | 'gaokao' | 'university';

export type PhysicsDomain =
  | 'mechanics'
  | 'electromagnetism'
  | 'circuits'
  | 'optics'
  | 'waves'
  | 'thermodynamics'
  | 'modern'
  | 'astrophysics';

export type ExternalSourceId =
  | 'phet'
  | 'myphysicslab'
  | 'ray-optics'
  | 'falstad'
  | 'geogebra';

export type ExternalRenderMode = 'iframe' | 'geogebra-embed';

export type ExternalSimLanguage = 'zh-CN' | 'en';

export interface ExternalSourceMeta {
  readonly id: ExternalSourceId;
  readonly name: string;
  readonly shortName: string;
  readonly license: string;
  readonly licenseUrl: string;
  readonly homepageUrl: string;
  readonly attribution: string;
  readonly defaultSandbox: string;
  readonly badgeClass: string;
}

export interface ExternalSimEntry {
  readonly id: string;
  readonly source: ExternalSourceId;
  readonly titleZh: string;
  readonly titleEn: string;
  readonly url: string;
  /** Optional local offline mirror path (preferred automatically when configured & reachable). */
  readonly localPath?: string;
  readonly renderMode?: ExternalRenderMode;
  /** Optional GeoGebra material ID when renderMode === 'geogebra-embed'. */
  readonly geogebraMaterialId?: string;
  readonly language: ExternalSimLanguage;
  readonly stage: EducationStage;
  readonly domain: PhysicsDomain;
  readonly bookOrder: 1 | 2 | 3 | 4 | 5 | 6 | 9;
  readonly chapterOrder: number;
  readonly textbookRef: string;
  readonly difficulty: '启蒙探究' | '基础新授' | '高三一轮' | '压轴专题' | '大学拓展';
  readonly license: string;
  readonly attributionUrl: string;
  readonly summary: string;
  readonly highlights: readonly string[];
  readonly teachingTips: readonly string[];
  readonly keywords: readonly string[];
  /** Native PhysForge simulation IDs replaced by this mature open-source entry in default catalogs. */
  readonly replacesNativeIds?: readonly string[];
  /** Related external sim IDs for quick classroom comparison. */
  readonly relatedExternalIds?: readonly string[];
}

export const EDUCATION_STAGE_LABELS: Readonly<Record<EducationStage, string>> = {
  junior: '初中启蒙',
  textbook: '高中课本',
  gaokao: '高考专题',
  university: '大学·竞赛',
};

export const PHYSICS_DOMAIN_LABELS: Readonly<Record<PhysicsDomain, string>> = {
  mechanics: '力学与运动',
  electromagnetism: '电磁场与感应',
  circuits: '电路与电子',
  optics: '光学',
  waves: '振动与波',
  thermodynamics: '热学',
  modern: '原子与近代',
  astrophysics: '天体与拓展',
};

export const PHYSICS_DOMAIN_ORDER: readonly PhysicsDomain[] = [
  'mechanics',
  'electromagnetism',
  'circuits',
  'optics',
  'waves',
  'thermodynamics',
  'modern',
  'astrophysics',
];

export const EXTERNAL_SOURCES: Readonly<Record<ExternalSourceId, ExternalSourceMeta>> = {
  phet: {
    id: 'phet',
    name: 'PhET Interactive Simulations',
    shortName: 'PhET 中文',
    license: 'CC-BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    homepageUrl: 'https://phet.colorado.edu/zh_CN/',
    attribution: 'PhET Interactive Simulations, University of Colorado Boulder (CC-BY 4.0)',
    defaultSandbox: 'allow-scripts allow-same-origin allow-forms allow-pointer-lock allow-downloads',
    badgeClass: 'bg-sky-500/15 text-sky-300 border border-sky-400/30',
  },
  myphysicslab: {
    id: 'myphysicslab',
    name: 'MyPhysicsLab',
    shortName: 'MyPhysicsLab',
    license: 'Apache-2.0',
    licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
    homepageUrl: 'https://www.myphysicslab.com/',
    attribution: 'MyPhysicsLab by Erik Neumann (Apache-2.0)',
    defaultSandbox: 'allow-scripts allow-same-origin allow-forms',
    badgeClass: 'bg-violet-500/15 text-violet-300 border border-violet-400/30',
  },
  'ray-optics': {
    id: 'ray-optics',
    name: 'Ray Optics Simulation',
    shortName: 'Ray Optics 中文',
    license: 'Apache-2.0',
    licenseUrl: 'https://www.apache.org/licenses/LICENSE-2.0',
    homepageUrl: 'https://phydemo.app/ray-optics/',
    attribution: 'Ray Optics Simulation by Yi-Ting Tu (Apache-2.0)',
    defaultSandbox: 'allow-scripts allow-same-origin allow-forms allow-downloads',
    badgeClass: 'bg-amber-500/15 text-amber-200 border border-amber-400/30',
  },
  falstad: {
    id: 'falstad',
    name: 'Falstad CircuitJS1 & Physics JS',
    shortName: 'Falstad JS',
    license: 'GPL-2.0',
    licenseUrl: 'https://www.gnu.org/licenses/old-licenses/gpl-2.0.html',
    homepageUrl: 'https://www.falstad.com/circuit/',
    attribution: 'Paul Falstad / Iain Sharp — Isolated iframe embed (GPL-2.0, no source copied)',
    defaultSandbox: 'allow-scripts allow-same-origin allow-forms allow-downloads',
    badgeClass: 'bg-rose-500/15 text-rose-200 border border-rose-400/30',
  },
  geogebra: {
    id: 'geogebra',
    name: 'GeoGebra 物理积件',
    shortName: 'GeoGebra',
    license: 'CC-BY-SA / 教育非商用',
    licenseUrl: 'https://www.geogebra.org/license',
    homepageUrl: 'https://www.geogebra.org/',
    attribution: 'GeoGebra Interactive Physics Applets (CC-BY-SA / Non-commercial education)',
    defaultSandbox: 'allow-scripts allow-same-origin allow-forms allow-popups',
    badgeClass: 'bg-teal-500/15 text-teal-200 border border-teal-400/30',
  },
};

export const EXTERNAL_SOURCE_ORDER: readonly ExternalSourceId[] = [
  'phet',
  'myphysicslab',
  'ray-optics',
  'falstad',
  'geogebra',
];

export interface TextbookBookMeta {
  readonly order: 1 | 2 | 3 | 4 | 5 | 6 | 9;
  readonly label: string;
}

export const TEXTBOOK_BOOKS: readonly TextbookBookMeta[] = [
  { order: 1, label: '必修第一册' },
  { order: 2, label: '必修第二册' },
  { order: 3, label: '必修第三册' },
  { order: 4, label: '选择性必修一' },
  { order: 5, label: '选择性必修二' },
  { order: 6, label: '选择性必修三' },
  { order: 9, label: '综合与拓展' },
];
