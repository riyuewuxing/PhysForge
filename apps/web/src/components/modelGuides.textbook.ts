import type { ModelGuideEntry } from './modelGuides.js';
import { BATCH2_MODEL_GUIDES } from './modelGuides.batch2.js';

/**
 * 人教版高中物理 6 册同步新课模型专用四段式简介表。
 * 规则：每新增一个新课模型，必须在此补充 what/why/observe/interact 四段说明（modelGuides.test.ts 强校验）。
 */
export const TEXTBOOK_MODEL_GUIDES: Readonly<Record<string, ModelGuideEntry>> = {
  'tb-b1-apparent-weight': {
    what: '对电梯轿厢内的台秤测重与人教版教材经典侧孔水瓶实验进行同步建模，支持恒定加速度、三阶段完整上下行及剪断缆绳自由落体三种工况。',
    why: '彻底讲透「超重与失重取决于加速度方向而非速度方向」这一高一核心易错点，并用视重 N = m(g+a) 与真实重力 mg 的同屏对比破除「超重就是重力变大」的迷思。',
    observe: '重点观察加速上升与减速下降同为超重（a 向上，N > mg）、减速上升与加速下降同为失重（a 向下，N < mg），以及自由落体完全失重时台秤归零、侧孔水柱瞬间停喷。',
    interact: '切换 5 套课堂预设，或直接上下拖动画布右侧的加速度矢量手柄 a，同步观察指针台秤读数、支持力/重力箭头长度变化以及下方 N-t/v-t 曲线。',
  },
  // [HYDROGEN-BATCH1-GUIDES-SLOT] 反重力（氢气）在此下方依次追加 Batch 1 模型四段式简介
  // [GEMINI-BATCH2-GUIDES-SLOT]
  ...BATCH2_MODEL_GUIDES,
};
