import { isSimulationPluginV2, isSimulationPluginV3, selectLiveFormulas, type StoryBeat, type StoryCameraKeyframe } from '@physforge/sim-sdk';
import { loadSimulationById } from '@physforge/simulations/catalog';
import type { LessonSegment } from '@physforge/workspace-vault';
import { lessonCanAdvanceTime } from './lessonPlaybackCapabilities.js';

export interface BeatSettings {
  camera?: StoryCameraKeyframe;
  autoFreeze?: StoryBeat['autoFreeze'];
  paramTweenMs: number;
  showFbd: boolean;
  highlightFormulaId?: string;
}
export interface BeatCapabilities {
  hasSpatialCamera: boolean;
  canFreeze: boolean;
  hasFbd: boolean;
  observations: { key: string; label: string; unit: string; initial: number }[];
  formulas: { id: string; label: string }[];
}

export interface BeatSettingsDraft {
  camera2d: boolean;
  camera3d: boolean;
  centerX: string; centerY: string; zoom: string;
  azimuth: string; polar: string; targetX: string; targetY: string; targetZ: string; height: string; morph: string;
  cameraMs: string; tweenMs: string;
  freeze: boolean; observable: string; operator: NonNullable<StoryBeat['autoFreeze']>['operator']; threshold: string; badge: string;
  fbd: boolean; formula: string;
}
const val = (value: number | undefined, fallback: number): string => String(value ?? fallback);

export function draftBeatSettings(beat: StoryBeat): BeatSettingsDraft {
  const a = beat.camera?.view2D;
  const b = beat.camera?.view3D;
  return {
    camera2d: Boolean(a), camera3d: Boolean(b),
    centerX: val(a?.centerX, 0), centerY: val(a?.centerY, 0), zoom: val(a?.zoom, 1),
    azimuth: val(b?.azimuthRad, 0.7), polar: val(b?.polarRad, 1.1),
    targetX: val(b?.target[0], 0), targetY: val(b?.target[1], 0), targetZ: val(b?.target[2], 0),
    height: val(b?.visibleHeight, 10), morph: val(b?.morphT, 0),
    cameraMs: val(beat.camera?.durationMs, 750), tweenMs: val(beat.paramTweenMs, 450),
    freeze: Boolean(beat.autoFreeze), observable: beat.autoFreeze?.observableKey ?? '',
    operator: beat.autoFreeze?.operator ?? '>=', threshold: val(beat.autoFreeze?.threshold, 0), badge: beat.autoFreeze?.badgeText ?? '',
    fbd: beat.layerOverrides?.showFbd ?? false, formula: beat.layerOverrides?.highlightFormulaId ?? ''
  };
}

function finite(raw: string, label: string, min = -Infinity, max = Infinity): number {
  const n = raw.trim() ? Number(raw) : NaN;
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(label + ' 数值无效或超出范围。');
  return n;
}

export function parseBeatSettings(draft: BeatSettingsDraft, capabilities: BeatCapabilities): BeatSettings {
  const settings: BeatSettings = { paramTweenMs: finite(draft.tweenMs, '参数过渡', 0, 60000), showFbd: draft.fbd };
  if (draft.fbd && !capabilities.hasFbd) throw new Error('当前实验不支持受力图。');
  if (draft.camera2d || draft.camera3d) {
    const camera: StoryCameraKeyframe = { durationMs: finite(draft.cameraMs, '镜头过渡', 0, 60000) };
    if (draft.camera2d) camera.view2D = { centerX: finite(draft.centerX, '中心 X'), centerY: finite(draft.centerY, '中心 Y'), zoom: finite(draft.zoom, '缩放', 0.0001, 20) };
    if (draft.camera3d) {
      if (!capabilities.hasSpatialCamera) throw new Error('当前实验不支持空间镜头。');
      camera.view3D = { azimuthRad: finite(draft.azimuth, '方位角'), polarRad: finite(draft.polar, '极角', 0, Math.PI),
        target: [finite(draft.targetX, '目标 X'), finite(draft.targetY, '目标 Y'), finite(draft.targetZ, '目标 Z')],
        visibleHeight: finite(draft.height, '可见高度', Number.MIN_VALUE), morphT: finite(draft.morph, '压平进度', 0, 1) };
    }
    settings.camera = camera;
  }
  if (draft.freeze) {
    if (!capabilities.canFreeze || !capabilities.observations.some(x => x.key === draft.observable)) throw new Error('请选择当前时序实验的真实观测量。');
    if (!draft.badge.trim()) throw new Error('请填写定格提示。');
    if (!['>=', '<=', 'cross'].includes(draft.operator)) throw new Error('无效定格条件。');
    settings.autoFreeze = { observableKey: draft.observable, operator: draft.operator, threshold: finite(draft.threshold, '定格阈值'), badgeText: draft.badge };
  }
  if (draft.formula) {
    if (!capabilities.formulas.some(x => x.id === draft.formula)) throw new Error('当前物理状态没有此公式。');
    settings.highlightFormulaId = draft.formula;
  }
  return settings;
}

/** Derive controls from actual selected beat parameters, not catalog-wide names
 * or the currently displayed (potentially different) experiment. */
export async function getBeatCapabilities(segment: LessonSegment, beatId: string): Promise<BeatCapabilities> {
  const model = await loadSimulationById(segment.scene.modelId);
  if (!model || model.meta.id !== segment.scene.modelId) throw new Error('无法加载实验模型。');
  let params = { ...segment.scene.params };
  let found = false;
  for (const beat of segment.deck?.beats ?? []) {
    params = { ...params, ...beat.paramPatch };
    if (beat.id === beatId) { found = true; break; }
  }
  if (!found) throw new Error('分镜不存在。');
  const state = model.engine.createInitialState(params);
  try {
    const values = model.engine.computeObservables(state, params);
    const observations = Object.entries(values).filter(([, value]) => Number.isFinite(value)).map(([key, initial]) => {
      const channel = model.telemetryChannels.find(c => c.key === key);
      return { key, label: channel?.label ?? key, unit: channel?.unit ?? '', initial };
    });
    const formulaMap = new Map<string, string>();
    for (const item of model.formatFormulas?.(state, params) ?? []) formulaMap.set(item.id, item.label);
    if (isSimulationPluginV3(model)) for (const item of selectLiveFormulas(model.liveFormulas, params)) formulaMap.set(item.id, item.title ?? item.id);
    return {
      hasSpatialCamera: isSimulationPluginV3(model) && Boolean(model.spatial3D) && Boolean(model.mountThreeScene || model.renderMode === 'hybrid' || model.renderMode === 'three3d'),
      hasFbd: isSimulationPluginV2(model) && Boolean(model.getForceVectors),
      canFreeze: lessonCanAdvanceTime(model, params),
      observations, formulas: [...formulaMap].map(([id, label]) => ({ id, label }))
    };
  } finally { model.engine.disposeState?.(state); }
}
