import { auditSceneHeadless } from '@physforge/ai-copilot';
import { loadSimulationById } from '@physforge/simulations/catalog';
import { parseLessonDocument, validateLessonModels, type LessonDocumentV1, type LessonModel } from '@physforge/workspace-vault';
import { isSimulationPluginV2, isSimulationPluginV3, selectLiveFormulas, type SceneDSL } from '@physforge/sim-sdk';

/** Validate each distinct scene/beat endpoint once in this app session. Runtime
 * playback and event reachability are separate acceptance gates. */
const accepted = new Map<string, LessonDocumentV1>();
const acceptedEndpoints = new Map<string, Awaited<ReturnType<typeof auditSceneHeadless>>>();
const ENDPOINT_CACHE_LIMIT = 128;

export async function validateLessonForUse(raw: unknown): Promise<LessonDocumentV1> {
  const parsed = parseLessonDocument(raw);
  const key = JSON.stringify(parsed);
  const cached = accepted.get(key);
  if (cached) return structuredClone(cached);
  const models = new Map<string, LessonModel>();
  const resolve = async (modelId: string) => {
    const existing = models.get(modelId);
    if (existing) return existing;
    const model = await loadSimulationById(modelId);
    if (model) models.set(modelId, model);
    return model;
  };
  const lesson = await validateLessonModels(parsed, resolve);
  const audited = new Map<string, Awaited<ReturnType<typeof auditSceneHeadless>>>();
  const audit = async (scene: SceneDSL) => {
    const sceneKey = JSON.stringify([scene.modelId, Object.entries(scene.params).sort(([a], [b]) => a.localeCompare(b))]);
    const prior = audited.get(sceneKey);
    if (prior) return prior;
    if (audited.size >= ENDPOINT_CACHE_LIMIT) throw new Error('课件中不同参数状态过多，请拆分课件。');
    let result = acceptedEndpoints.get(sceneKey);
    if (!result) {
      result = await auditSceneHeadless(scene, { pluginResolver: resolve });
      if (!result.passed || !result.scene) throw new Error(`物理场景验算失败 ${scene.modelId}: ${result.errors.join('; ')}`);
      if (acceptedEndpoints.size >= ENDPOINT_CACHE_LIMIT) acceptedEndpoints.delete(acceptedEndpoints.keys().next().value!);
      acceptedEndpoints.set(sceneKey, result);
    }
    audited.set(sceneKey, result);
    return result;
  };
  for (const segment of lesson.segments) {
    const model = await resolve(segment.scene.modelId);
    if (!model) throw new Error('模型不存在。');
    // Resolve omitted presentation defaults into the saved snapshot, so beat order changes cannot inherit another beat's layers.
    segment.scene.visibleLayers ??= model.layers.filter(layer => layer.defaultVisible).map(layer => layer.id);
    segment.scene.activeFrameId ??= 'ground';
    let params = { ...segment.scene.params };
    await audit(segment.scene);
    for (const beat of segment.deck?.beats ?? []) {
      params = { ...params, ...beat.paramPatch };
      const result = await audit({ ...segment.scene, params });
      const timeSemantics = typeof model.timeSemantics === 'function' ? model.timeSemantics(params) : model.timeSemantics;
      if (beat.autoFreeze && (timeSemantics === 'static-analytic' || !Object.hasOwn(result.finalObservables, beat.autoFreeze.observableKey))) throw new Error(`无效定格量或静态实验: ${beat.autoFreeze.observableKey}`);
      if (beat.camera?.view3D && (!isSimulationPluginV3(model) || !model.spatial3D)) throw new Error('模型没有空间镜头契约。');
      if (beat.layerOverrides?.showFbd && (!isSimulationPluginV2(model) || !model.getForceVectors)) throw new Error('模型不支持受力图。');
      const formula = beat.layerOverrides?.highlightFormulaId;
      if (formula) {
        const initial = model.engine.createInitialState(params);
        try {
          const live = isSimulationPluginV3(model) ? selectLiveFormulas(model.liveFormulas, params) : [];
          if (!model.formatFormulas?.(initial, params).some(item => item.id === formula) && !live.some(item => item.id === formula)) throw new Error(`无效公式 ID: ${formula}`);
        } finally { model.engine.disposeState?.(initial); }
      }
    }
  }
  if (accepted.size >= 8) accepted.delete(accepted.keys().next().value!);
  accepted.set(key, structuredClone(lesson));
  return lesson;
}
