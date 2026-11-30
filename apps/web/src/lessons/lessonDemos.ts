import { resolvePluginParams, type StoryBeat } from '@physforge/sim-sdk';
import { loadSimulationById } from '@physforge/simulations/catalog';
import type { LessonDocumentV1, LessonSegment } from '@physforge/workspace-vault';
import { validateLessonForUse } from './lessonValidation.js';

interface DemoBeat {
  presetId: string;
  title: string;
  caption: string;
  notes: string;
}
interface DemoSegment { modelId: string; label: string; beats: readonly DemoBeat[] }
interface DemoSpec { id: string; title: string; objectives: string[]; segments: readonly DemoSegment[] }
const specs: readonly DemoSpec[] = [
  { id: 'mechanics-energy-constraints', title: '示范课 · 力学中的能量与约束',
    objectives: ['辨析相对滑移与摩擦做功', '使用能量和径向动力学解释约束失效'], segments: [
      { modelId: 'mech-block-conveyor', label: '传送带与板块', beats: [
        { presetId: 'conveyor-horizontal-startup', title: '预测共速', caption: '摩擦力可以使物块加速；相对滑动决定生热。', notes: '先预测摩擦方向，再运行观察速度、相对滑移和能量。' },
        { presetId: 'plank-smooth-ground-momentum', title: '改变系统边界', caption: '光滑地面上，板块系统水平方向总动量守恒。', notes: '比较固定传送带与可动木板，为什么不能直接套用相同的系统能量结论？' }
      ]},
      { modelId: 'mech-vertical-circular', label: '竖直圆周约束', beats: [
        { presetId: 'inner-loop-subcritical', title: '约束失效', caption: '内轨只能提供支持力，不能提供拉力。', notes: '先列径向方程，运行观察反力变为零后是否继续满足接触条件。' },
        { presetId: 'inner-loop-critical', title: '临界完整圆周', caption: '最高点恰好零反力，不等于必然脱离。', notes: '用机械能守恒与最高点向心力条件推导最低点临界速度。' }
      ]}
    ]},
  { id: 'electromagnetism-energy', title: '示范课 · 电磁感应与能量',
    objectives: ['从磁通变化解释感应电动势', '比较感应电流、机械能和电路能量转移', '辨析感生电场与电磁阻尼'], segments: [
      { modelId: 'em-wireframe-rotation', label: '磁通变化与感应', beats: [
        { presetId: 'wireframe-offgrid-flux', title: '线框进出磁场', caption: '有向磁通变化率决定感应电动势。', notes: '先选定回路正方向，比较部分进入和完全进入的磁通及电动势。' },
        { presetId: 'triangle-loop-linear-emf', title: '改变线框形状', caption: '切割有效宽度随位置变化，电动势也会改变。', notes: '比较同一位置的有效宽度；实际速度由动力学决定，不把宽度与实际电动势简单等同。' }
      ]},
      { modelId: 'em-induction-double-rod', label: '感应与电路能量', beats: [
        { presetId: 'double-rod-momentum-conservation', title: '双杆感应', caption: '等宽光滑导轨上，双杆相互作用并产生焦耳热。', notes: '选定双杆系统，讨论动量守恒和机械能减少的条件。' },
        { presetId: 'single-rod-capacitor', title: '电容储能', caption: '感应电流把机械能转移至电路，电容器储存电能。', notes: '对照电阻负载，解释电场能和焦耳热的区别。' }
      ]},
      { modelId: 'em-eddy-vortex-field', label: '感生电场与阻尼', beats: [
        { presetId: 'betatron-vortex-acceleration', title: '感生涡旋电场', caption: '变化的磁场产生环向感生电场。', notes: '讨论环向电场的环量与磁通变化率，并区分感生电场做功和磁力不做功。' },
        { presetId: 'eddy-solid-vs-slotted-pendulum', title: '电磁阻尼对照', caption: '等效阻尼越强，机械能耗散越快。', notes: '比较同初态整块铜板与开槽铜板的模拟；此处采用等效阻尼模型，不是直接求解全部涡流分布。' }
      ]}
    ]},
  { id: 'optics-ray-wave', title: '示范课 · 从光线到波动光学',
    objectives: ['识别几何光学与波动光学的适用范围', '通过变量控制研究干涉条纹'], segments: [
      { modelId: 'builder-optics-ray', label: '光线模型', beats: [
        { presetId: 'parallel-glass-slab', title: '折射与侧移', caption: '平行玻璃砖的出射光线与入射光线平行。', notes: '在相同外介质、平行界面条件下，比较折射角和侧移。' },
        { presetId: 'thin-lens-real-image', title: '薄透镜成像', caption: '薄透镜成像由物距、像距与焦距共同决定。', notes: '改变物距，观察像的位置和大小；注意近轴薄透镜近似。' }
      ]},
      { modelId: 'optics-wave-interference', label: '波动模型', beats: [
        { presetId: 'air-wedge-flat-fringes', title: '空气劈尖', caption: '相邻等厚干涉条纹对应固定的厚度差。', notes: '固定折射率与劈尖角，改变波长并比较条纹间隔。' },
        { presetId: 'newtons-rings-standard', title: '牛顿环', caption: '曲面气隙的等厚点构成同心圆环。', notes: '比较劈尖的平行条纹与牛顿环；接触处暗斑依赖反射相位条件。' }
      ]}
    ]}
];
export const lessonDemoCatalog = specs.map(({id,title,objectives})=>({id,title,objectives:[...objectives]}));
/** Use repository-authored preset IDs, fail closed if any model/preset disappears.
 * Do not import all simulation modules at startup. */
export async function createDemoLesson(demoId: string, newId: string): Promise<LessonDocumentV1> {
  const spec = specs.find(x=>x.id === demoId);
  if (!spec) throw new Error('示范课不存在。');
  const segments: LessonSegment[] = [];
  for (const [index, seg] of spec.segments.entries()) {
    const model = await loadSimulationById(seg.modelId);
    if (!model || model.meta.id !== seg.modelId) throw new Error('示范课模型不存在：' + seg.modelId);
    const snapshots = seg.beats.map((b, i) => {
      const preset = model.presets.find(p=>p.id === b.presetId);
      if (!preset) throw new Error('示范课预设不存在：' + b.presetId);
      return { preset, beat: { id: 'b' + (i+1), title: b.title, caption: b.caption, speakerNotes: b.notes,
        paramPatch: resolvePluginParams(model.paramSchema, preset.params), paramTweenMs: 0, simAction: 'reset-pause',
        layerOverrides: { visibleLayerIds: preset.visibleLayers ?? model.layers.filter(l=>l.defaultVisible).map(l=>l.id), referenceFrameId: 'ground' } } satisfies StoryBeat };
    });
    const first = snapshots[0]!;
    const id = 'segment-' + (index+1);
    segments.push({ id, label: seg.label, scene: { schemaVersion: '2.0', modelId: seg.modelId, presetId: first.preset.id,
      title: seg.label, params: { ...first.beat.paramPatch }, visibleLayers: [...first.beat.layerOverrides.visibleLayerIds], activeFrameId: 'ground' },
      deck: { id: id + ':deck', modelId: seg.modelId, title: seg.label, beats: snapshots.map(x=>x.beat) } });
  }
  return validateLessonForUse({ schemaVersion: '1.0', id: newId, revision: 1, title: spec.title, objectives: [...spec.objectives], segments });
}
