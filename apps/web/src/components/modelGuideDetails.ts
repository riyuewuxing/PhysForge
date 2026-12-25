import { FLAGSHIP1_MODEL_GUIDE_DETAILS } from './modelGuideDetails.flagship1.js';
import { FLAGSHIP2_MODEL_GUIDE_DETAILS } from './modelGuideDetails.flagship2.js';
import { TEXTBOOK_MODEL_GUIDE_DETAILS } from './modelGuideDetails.textbook.js';
import { V5_MODEL_GUIDE_DETAILS } from './modelGuideDetails.v5.js';
import { V6_MODEL_GUIDE_DETAILS } from './modelGuideDetails.v6.js';

export interface GuideFormulaItem {
  /** 公式名称或物理规律标题 */
  readonly name: string;
  /** 标准 KaTeX LaTeX 表达式（必须通过 strict throwOnError 校验） */
  readonly latex: string;
  /** 适用条件、物理意义或临界判据简注 */
  readonly condition: string;
}

export interface GuideVariableItem {
  /** 标准 KaTeX 物理量符号 */
  readonly symbol: string;
  /** 物理量中文名称 */
  readonly name: string;
  /** 国际单位或量纲说明 */
  readonly unit: string;
  /** 在本模型中的物理含义与作用 */
  readonly meaning: string;
}

export interface GuideDerivationStep {
  /** 推导步骤标题 */
  readonly title: string;
  /** 物理建模与逻辑推导说明 */
  readonly detail: string;
  /** 本步骤对应的关键公式（可选 KaTeX） */
  readonly latex?: string;
}

export interface GuideDemoStep {
  /** 课堂教学环节标签 */
  readonly stage: string;
  /** 教师操作动作与画面引导 */
  readonly action: string;
  /** 课堂提问或高频易错点拨（可选） */
  readonly prompt?: string;
}

export interface ModelGuideDetail {
  /** 核心物理公式（2–4 条） */
  readonly formulas: readonly GuideFormulaItem[];
  /** 核心符号与变量说明（3–6 项） */
  readonly variables: readonly GuideVariableItem[];
  /** 原理推导要点（3–4 步逻辑链） */
  readonly derivation: readonly GuideDerivationStep[];
  /** 课堂演示步骤（3–4 步一线实操流程） */
  readonly demoSteps: readonly GuideDemoStep[];
}

export const MODEL_GUIDE_DETAILS: Readonly<Record<string, ModelGuideDetail>> = {
  ...FLAGSHIP1_MODEL_GUIDE_DETAILS,
  ...FLAGSHIP2_MODEL_GUIDE_DETAILS,
  ...TEXTBOOK_MODEL_GUIDE_DETAILS,
  ...V5_MODEL_GUIDE_DETAILS,
  ...V6_MODEL_GUIDE_DETAILS,
};

export function getModelGuideDetail(modelId: string): ModelGuideDetail | undefined {
  return MODEL_GUIDE_DETAILS[modelId];
}
