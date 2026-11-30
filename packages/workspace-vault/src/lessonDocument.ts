import { isSimulationPluginV3, resolvePluginParams, type AnyParamFieldSpec, type ParamRecord, type SceneDSL, type SimulationPluginV2, type StoryBeat, type StoryCameraKeyframe, type StoryDeck } from '@physforge/sim-sdk';

/** V3.2: stable, self-contained scene snapshots; StoryRunner remains the only beat runner. */
export interface LessonSegment {
  id: string;
  label: string;
  scene: SceneDSL;
  deck?: StoryDeck;
}

export interface LessonDocumentV1 {
  schemaVersion: '1.0';
  id: string;
  title: string;
  revision: number;
  curriculumRef?: string;
  objectives: string[];
  segments: LessonSegment[];
}

export type LessonModel = SimulationPluginV2<ParamRecord, unknown>;
export type LessonModelResolver = (modelId: string) => Promise<LessonModel | undefined>;
export const LESSON_LIMITS = { segments: 64, beatsPerSegment: 64, objectives: 64, params: 256, text: 12000, id: 160, jsonBytes: 2_000_000 } as const;

function invalid(path: string, message: string): never {
  throw new Error(`Invalid lesson at ${path}: ${message}`);
}
function object(raw: unknown, path: string, allowed: readonly string[]): Record<string, unknown> {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw) ||
      (Object.getPrototypeOf(raw) !== Object.prototype && Object.getPrototypeOf(raw) !== null)) {
    invalid(path, 'expected a plain object');
  }
  const value = raw as Record<string, unknown>;
  for (const key of Object.keys(value)) if (!allowed.includes(key)) invalid(`${path}.${key}`, 'unknown field');
  return value;
}
function str(raw: unknown, path: string, max: number = LESSON_LIMITS.text, empty = false): string {
  if (typeof raw !== 'string' || raw.length > max || (!empty && !raw.trim())) invalid(path, 'invalid text');
  return raw;
}
function id(raw: unknown, path: string): string {
  const value = str(raw, path, LESSON_LIMITS.id);
  if (!/^[a-zA-Z0-9][a-zA-Z0-9._:-]*$/.test(value) || ['constructor', 'prototype', '__proto__'].includes(value)) invalid(path, 'invalid stable ID');
  return value;
}
function num(raw: unknown, path: string, min = -Infinity, max = Infinity): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) invalid(path, 'invalid finite number');
  return raw;
}
function bool(raw: unknown, path: string): boolean {
  if (typeof raw !== 'boolean') invalid(path, 'expected boolean');
  return raw;
}
function list<T>(raw: unknown, path: string, max: number, parse: (item: unknown, path: string) => T, nonempty = false): T[] {
  if (!Array.isArray(raw) || raw.length > max || (nonempty && raw.length === 0)) invalid(path, 'invalid array length');
  return Array.from(raw, (item, i) => parse(item, `${path}[${i}]`));
}
function unique(values: readonly string[], path: string): void {
  if (new Set(values).size !== values.length) invalid(path, 'duplicate ID');
}
function optionalText(raw: unknown, path: string): string | undefined {
  return raw === undefined ? undefined : str(raw, path);
}
function ids(raw: unknown, path: string): string[] {
  const values = list(raw, path, LESSON_LIMITS.params, id);
  unique(values, path);
  return values;
}
function params(raw: unknown, path: string): ParamRecord {
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw) ||
      (Object.getPrototypeOf(raw) !== Object.prototype && Object.getPrototypeOf(raw) !== null)) invalid(path, 'expected parameter object');
  const pairs = Object.entries(raw);
  if (pairs.length > LESSON_LIMITS.params) invalid(path, 'too many parameters');
  const result: ParamRecord = {};
  for (const [key, value] of pairs) {
    id(key, `${path}.key`);
    if (typeof value === 'number') result[key] = num(value, `${path}.${key}`);
    else if (typeof value === 'boolean') result[key] = value;
    else result[key] = str(value, `${path}.${key}`, LESSON_LIMITS.text, true);
  }
  return result;
}
function scene(raw: unknown, path: string): SceneDSL {
  const o = object(raw, path, ['schemaVersion', 'modelId', 'presetId', 'title', 'params', 'visibleLayers', 'activeFrameId', 'notes']);
  if (o.schemaVersion !== '2.0') invalid(`${path}.schemaVersion`, 'expected SceneDSL 2.0');
  return {
    schemaVersion: '2.0', modelId: id(o.modelId, `${path}.modelId`), params: params(o.params, `${path}.params`),
    ...(o.presetId === undefined ? {} : { presetId: id(o.presetId, `${path}.presetId`) }),
    ...(o.title === undefined ? {} : { title: str(o.title, `${path}.title`) }),
    ...(o.visibleLayers === undefined ? {} : { visibleLayers: ids(o.visibleLayers, `${path}.visibleLayers`) }),
    ...(o.activeFrameId === undefined ? {} : { activeFrameId: id(o.activeFrameId, `${path}.activeFrameId`) }),
    ...(o.notes === undefined ? {} : { notes: str(o.notes, `${path}.notes`, LESSON_LIMITS.text, true) })
  };
}
function camera(raw: unknown, path: string): StoryCameraKeyframe {
  const o = object(raw, path, ['view2D', 'view3D', 'durationMs']);
  const result: StoryCameraKeyframe = {};
  if (o.durationMs !== undefined) result.durationMs = num(o.durationMs, `${path}.durationMs`, 0, 60000);
  if (o.view2D !== undefined) {
    const v = object(o.view2D, `${path}.view2D`, ['centerX', 'centerY', 'zoom']);
    result.view2D = { centerX: num(v.centerX, `${path}.centerX`), centerY: num(v.centerY, `${path}.centerY`), zoom: num(v.zoom, `${path}.zoom`, 0.0001, 20) };
  }
  if (o.view3D !== undefined) {
    const v = object(o.view3D, `${path}.view3D`, ['azimuthRad', 'polarRad', 'target', 'visibleHeight', 'morphT']);
    const target = list(v.target, `${path}.target`, 3, (x, p) => num(x, p));
    if (target.length !== 3) invalid(`${path}.target`, 'expected three coordinates');
    result.view3D = {
      azimuthRad: num(v.azimuthRad, `${path}.azimuthRad`), polarRad: num(v.polarRad, `${path}.polarRad`, 0, Math.PI),
      target: [target[0]!, target[1]!, target[2]!], visibleHeight: num(v.visibleHeight, `${path}.visibleHeight`, Number.MIN_VALUE),
      morphT: num(v.morphT, `${path}.morphT`, 0, 1)
    };
  }
  if (!result.view2D && !result.view3D) invalid(path, 'missing camera view');
  return result;
}
function beat(raw: unknown, path: string): StoryBeat {
  const o = object(raw, path, ['id', 'title', 'caption', 'speakerNotes', 'paramPatch', 'paramTweenMs', 'simAction', 'autoFreeze', 'layerOverrides', 'camera']);
  const result: StoryBeat = {
    id: id(o.id, `${path}.id`), title: str(o.title, `${path}.title`),
    caption: str(o.caption, `${path}.caption`, LESSON_LIMITS.text, true),
    speakerNotes: str(o.speakerNotes, `${path}.speakerNotes`, LESSON_LIMITS.text, true)
  };
  if (o.paramPatch !== undefined) result.paramPatch = params(o.paramPatch, `${path}.paramPatch`);
  if (o.paramTweenMs !== undefined) result.paramTweenMs = num(o.paramTweenMs, `${path}.paramTweenMs`, 0, 60000);
  if (o.simAction !== undefined) {
    const action = o.simAction;
    if (action !== 'keep' && action !== 'reset-pause' && action !== 'reset-play' && action !== 'play' && action !== 'pause') invalid(`${path}.simAction`, 'unknown action');
    result.simAction = action;
  }
  if (o.autoFreeze !== undefined) {
    const a = object(o.autoFreeze, `${path}.autoFreeze`, ['observableKey', 'operator', 'threshold', 'badgeText']);
    const operator = a.operator;
    if (operator !== '>=' && operator !== '<=' && operator !== 'cross') invalid(`${path}.autoFreeze.operator`, 'unknown operator');
    result.autoFreeze = { observableKey: id(a.observableKey, `${path}.autoFreeze.observableKey`), operator, threshold: num(a.threshold, `${path}.autoFreeze.threshold`), badgeText: str(a.badgeText, `${path}.autoFreeze.badgeText`) };
  }
  if (o.layerOverrides !== undefined) {
    const l = object(o.layerOverrides, `${path}.layerOverrides`, ['showFbd', 'visibleLayerIds', 'referenceFrameId', 'highlightFormulaId']);
    result.layerOverrides = {
      ...(l.showFbd === undefined ? {} : { showFbd: bool(l.showFbd, `${path}.showFbd`) }),
      ...(l.visibleLayerIds === undefined ? {} : { visibleLayerIds: ids(l.visibleLayerIds, `${path}.visibleLayerIds`) }),
      ...(l.referenceFrameId === undefined ? {} : { referenceFrameId: id(l.referenceFrameId, `${path}.referenceFrameId`) }),
      ...(l.highlightFormulaId === undefined ? {} : { highlightFormulaId: id(l.highlightFormulaId, `${path}.highlightFormulaId`) })
    };
  }
  if (o.camera !== undefined) result.camera = camera(o.camera, `${path}.camera`);
  return result;
}
function deck(raw: unknown, path: string): StoryDeck {
  const o = object(raw, path, ['id', 'modelId', 'title', 'subtitle', 'beats']);
  const beats = list(o.beats, `${path}.beats`, LESSON_LIMITS.beatsPerSegment, beat, true);
  unique(beats.map(b => b.id), `${path}.beats`);
  return { id: id(o.id, `${path}.id`), modelId: id(o.modelId, `${path}.modelId`), title: str(o.title, `${path}.title`), ...(o.subtitle === undefined ? {} : { subtitle: str(o.subtitle, `${path}.subtitle`) }), beats };
}
function segment(raw: unknown, path: string): LessonSegment {
  const o = object(raw, path, ['id', 'label', 'scene', 'deck']);
  const value = scene(o.scene, `${path}.scene`);
  const d = o.deck === undefined ? undefined : deck(o.deck, `${path}.deck`);
  if (d && d.modelId !== value.modelId) invalid(`${path}.deck.modelId`, 'deck belongs to another model');
  return { id: id(o.id, `${path}.id`), label: str(o.label, `${path}.label`), scene: value, ...(d === undefined ? {} : { deck: d }) };
}

/** Copies only validated fields; never returns aliases to caller-owned objects. Shape validation alone is not model validation. */
export function parseLessonDocument(raw: unknown): LessonDocumentV1 {
  const o = object(raw, 'lesson', ['schemaVersion', 'id', 'title', 'revision', 'curriculumRef', 'objectives', 'segments']);
  if (o.schemaVersion !== '1.0') invalid('lesson.schemaVersion', 'unsupported lesson version');
  const revision = num(o.revision, 'lesson.revision', 1, Number.MAX_SAFE_INTEGER);
  if (!Number.isSafeInteger(revision)) invalid('lesson.revision', 'expected positive integer revision');
  const segments = list(o.segments, 'lesson.segments', LESSON_LIMITS.segments, segment, true);
  unique(segments.map(s => s.id), 'lesson.segments');
  const value: LessonDocumentV1 = {
    schemaVersion: '1.0', id: id(o.id, 'lesson.id'), title: str(o.title, 'lesson.title'), revision,
    objectives: list(o.objectives, 'lesson.objectives', LESSON_LIMITS.objectives, str),
    ...(o.curriculumRef === undefined ? {} : { curriculumRef: optionalText(o.curriculumRef, 'lesson.curriculumRef') }),
    segments
  };
  if (new TextEncoder().encode(JSON.stringify(value)).byteLength > LESSON_LIMITS.jsonBytes) invalid('lesson', 'document exceeds byte budget');
  return value;
}

function verifyParams(values: ParamRecord, fields: readonly AnyParamFieldSpec[], path: string, complete: boolean): void {
  const schema = new Map(fields.map(field => [field.key, field]));
  for (const [key, value] of Object.entries(values)) {
    const field = schema.get(key);
    if (!field) invalid(`${path}.${key}`, 'unknown model parameter');
    if (field.kind === 'number') {
      num(value, `${path}.${key}`, field.min, field.max);
    } else if (field.kind === 'boolean') {
      bool(value, `${path}.${key}`);
    } else if (typeof value !== 'string' || (field.customTextMaxLength !== undefined
      ? !value.trim() || value.length > field.customTextMaxLength
      : !field.options.some(option => option.value === value))) invalid(`${path}.${key}`, 'invalid select value');
  }
  if (complete) for (const field of fields) if (!Object.hasOwn(values, field.key)) invalid(`${path}.${field.key}`, 'snapshot is missing a parameter');
}
function verifyLayers(values: readonly string[] | undefined, plugin: LessonModel, path: string): void {
  for (const value of values ?? []) if (!plugin.layers.some(layer => layer.id === value)) invalid(path, `unknown layer ${value}`);
}
function verifyFrame(value: string | undefined, plugin: LessonModel, path: string): void {
  if (value !== undefined && value !== 'ground' && !plugin.referenceFrames?.some(frame => frame.id === value)) invalid(path, `unknown frame ${value}`);
}

/** Validate actual catalog identity, complete parameter snapshots, layers, frames and authored beat patches.
 * Engine/physical audits and real-time event reachability are additional gates, not claimed here. */
export async function validateLessonModels(raw: unknown, resolveModel: LessonModelResolver): Promise<LessonDocumentV1> {
  const document = parseLessonDocument(raw);
  const cache = new Map<string, LessonModel>();
  for (const [i, s] of document.segments.entries()) {
    const path = `lesson.segments[${i}]`;
    const modelId = s.scene.modelId;
    const plugin = cache.get(modelId) ?? await resolveModel(modelId);
    if (!plugin || plugin.meta.id !== modelId) invalid(`${path}.scene.modelId`, 'unknown or non-canonical model');
    cache.set(modelId, plugin);
    verifyParams(s.scene.params, plugin.paramSchema, `${path}.scene.params`, true);
    verifyLayers(s.scene.visibleLayers, plugin, `${path}.scene.visibleLayers`);
    verifyFrame(s.scene.activeFrameId, plugin, `${path}.scene.activeFrameId`);
    for (const [j, b] of (s.deck?.beats ?? []).entries()) {
      const p = `${path}.deck.beats[${j}]`;
      if (b.paramPatch) verifyParams(b.paramPatch, plugin.paramSchema, `${p}.paramPatch`, false);
      verifyLayers(b.layerOverrides?.visibleLayerIds, plugin, `${p}.layerOverrides.visibleLayerIds`);
      verifyFrame(b.layerOverrides?.referenceFrameId, plugin, `${p}.layerOverrides.referenceFrameId`);
      if (b.camera?.view3D && (!isSimulationPluginV3(plugin) || !plugin.spatial3D ||
          (!plugin.mountThreeScene && plugin.renderMode !== 'hybrid' && plugin.renderMode !== 'three3d'))) {
        invalid(`${p}.camera.view3D`, 'model has no spatial camera renderer');
      }
    }
  }
  return document;
}

/** Explicit migration: resolve an old scene once, reject bad supplied values, freeze all defaults.
 * The old record is not modified. The caller still performs normal lesson validation before save. */
export async function migrateLegacySceneToLesson(raw: unknown, identity: { id: string; title: string }, resolveModel: LessonModelResolver): Promise<LessonDocumentV1> {
  const old = scene(raw, 'legacyScene');
  const plugin = await resolveModel(old.modelId);
  if (!plugin) invalid('legacyScene.modelId', 'unknown model');
  verifyParams(old.params, plugin.paramSchema, 'legacyScene.params', false);
  verifyLayers(old.visibleLayers, plugin, 'legacyScene.visibleLayers');
  verifyFrame(old.activeFrameId, plugin, 'legacyScene.activeFrameId');
  return validateLessonModels({
    schemaVersion: '1.0', id: identity.id, title: identity.title, revision: 1, objectives: [],
    segments: [{ id: 'segment-1', label: old.title ?? identity.title, scene: { ...old, modelId: plugin.meta.id,
      params: resolvePluginParams<ParamRecord>(plugin.paramSchema, old.params),
      visibleLayers: old.visibleLayers ?? plugin.layers.filter(layer => layer.defaultVisible).map(layer => layer.id),
      activeFrameId: old.activeFrameId ?? 'ground'
    } }]
  }, resolveModel);
}
