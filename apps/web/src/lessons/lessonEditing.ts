import { LESSON_LIMITS, parseLessonDocument, type LessonDocumentV1, type LessonSegment } from '@physforge/workspace-vault';
import type { BeatSettings } from './lessonBeatSettings.js';
import type { SceneDSL, StoryBeat, StoryDeck } from '@physforge/sim-sdk';

export type LessonEdit =
  | { kind: 'metadata'; title: string; objectives: string[]; curriculumRef?: string }
  | { kind: 'append'; segment: LessonSegment }
  | { kind: 'label'; segmentId: string; label: string }
  | { kind: 'move-segment'; segmentId: string; delta: -1 | 1 }
  | { kind: 'copy-segment'; segmentId: string; newId: string }
  | { kind: 'remove-segment'; segmentId: string }
  | { kind: 'capture-beat'; segmentId: string; beatId: string; scene: SceneDSL; camera?: StoryBeat['camera'] }
  | { kind: 'edit-beat'; segmentId: string; beatId: string; title: string; caption: string; speakerNotes: string; simAction: NonNullable<StoryBeat['simAction']> }
  | { kind: 'advanced-beat'; segmentId: string; beatId: string; settings: BeatSettings }
  | { kind: 'move-beat'; segmentId: string; beatId: string; delta: -1 | 1 }
  | { kind: 'copy-beat'; segmentId: string; beatId: string; newId: string }
  | { kind: 'remove-beat'; segmentId: string; beatId: string };

function requireIndex<T extends {id: string}>(items: readonly T[], id: string): number {
  const index = items.findIndex(item => item.id === id);
  if (index < 0) throw new Error('目标已不存在，请重新选择。');
  return index;
}
function move<T>(items: T[], index: number, delta: -1 | 1): void {
  const target = index + delta;
  if (target < 0 || target >= items.length) throw new Error('已到列表边界。');
  [items[index], items[target]] = [items[target]!, items[index]!];
}

/** Materialize parameter/layer/frame snapshots before editing beat order.
 * Reordering must not silently make a partial patch inherit another beat's parameter values.
 * Camera and explicit play/freeze actions retain their authored semantics. */
export function materializeLessonDeck(segment: LessonSegment): StoryDeck | undefined {
  if (!segment.deck) return undefined;
  let params = { ...segment.scene.params };
  let layers = segment.scene.visibleLayers?.slice();
  let frame = segment.scene.activeFrameId ?? 'ground';
  let fbd = false;
  const deck = structuredClone(segment.deck);
  deck.beats = deck.beats.map(beat => {
    params = { ...params, ...beat.paramPatch };
    if (beat.layerOverrides?.visibleLayerIds !== undefined) layers = [...beat.layerOverrides.visibleLayerIds];
    if (beat.layerOverrides?.referenceFrameId !== undefined) frame = beat.layerOverrides.referenceFrameId;
    if (beat.layerOverrides?.showFbd !== undefined) fbd = beat.layerOverrides.showFbd;
    return { ...beat, paramPatch: { ...params },
      layerOverrides: { ...beat.layerOverrides, referenceFrameId: frame,
        ...(layers === undefined ? {} : { visibleLayerIds: [...layers] }),
        ...(fbd === undefined ? {} : { showFbd: fbd }) } };
  });
  return deck;
}

export function applyLessonEdit(current: LessonDocumentV1, command: LessonEdit): LessonDocumentV1 {
  const next = parseLessonDocument(current);
  if (command.kind === 'metadata') {
    next.title = command.title;
    next.objectives = [...command.objectives];
    if (command.curriculumRef?.trim()) next.curriculumRef = command.curriculumRef;
    else delete next.curriculumRef;
  } else if (command.kind === 'append') {
    next.segments.push(structuredClone(command.segment));
  } else {
    const index = requireIndex(next.segments, command.segmentId);
    const segment = next.segments[index]!;
    switch (command.kind) {
      case 'label': segment.label = command.label; break;
      case 'move-segment': move(next.segments, index, command.delta); break;
      case 'copy-segment': {
        const copy = structuredClone(segment);
        copy.id = command.newId;
        copy.label += '（副本）';
        if (copy.deck) copy.deck.id = command.newId + ':deck';
        next.segments.splice(index + 1, 0, copy);
        break;
      }
      case 'remove-segment':
        if (next.segments.length <= 1) throw new Error('课件至少需要一个实验。');
        next.segments.splice(index, 1);
        break;
      case 'capture-beat': {
        if (command.scene.modelId !== segment.scene.modelId) throw new Error('只能捕获当前实验所属模型的分镜。');
        const deck = materializeLessonDeck(segment) ?? {
          id: segment.id + ':deck', modelId: segment.scene.modelId, title: segment.label, beats: []
        };
        deck.beats.push({ id: command.beatId, title: '分镜 ' + (deck.beats.length + 1),
          caption: segment.label, speakerNotes: '', paramPatch: { ...command.scene.params },
          paramTweenMs: 0, simAction: 'reset-pause',
          ...(command.camera ? { camera: structuredClone(command.camera) } : {}),
          layerOverrides: { visibleLayerIds: command.scene.visibleLayers?.slice(), referenceFrameId: command.scene.activeFrameId ?? 'ground' } });
        segment.deck = deck;
        break;
      }
      case 'edit-beat': {
        const deck = segment.deck;
        if (!deck) throw new Error('尚未创建分镜。');
        const i = requireIndex(deck.beats, command.beatId);
        deck.beats[i] = { ...deck.beats[i]!, title: command.title, caption: command.caption,
          speakerNotes: command.speakerNotes, simAction: command.simAction };
        break;
      }
      case 'advanced-beat': {
        const deck = segment.deck;
        if (!deck) throw new Error('尚未创建分镜。');
        const i = requireIndex(deck.beats, command.beatId);
        const beat = deck.beats[i]!;
        const { camera, autoFreeze, paramTweenMs, showFbd, highlightFormulaId } = command.settings;
        if (camera) beat.camera = structuredClone(camera); else delete beat.camera;
        if (autoFreeze) beat.autoFreeze = structuredClone(autoFreeze); else delete beat.autoFreeze;
        beat.paramTweenMs = paramTweenMs;
        beat.layerOverrides = { ...beat.layerOverrides, showFbd };
        if (highlightFormulaId) beat.layerOverrides.highlightFormulaId = highlightFormulaId;
        else delete beat.layerOverrides.highlightFormulaId;
        break;
      }
      case 'move-beat': case 'copy-beat': case 'remove-beat': {
        const deck = materializeLessonDeck(segment);
        if (!deck) throw new Error('尚未创建分镜。');
        const i = requireIndex(deck.beats, command.beatId);
        if (command.kind === 'move-beat') move(deck.beats, i, command.delta);
        else if (command.kind === 'copy-beat') deck.beats.splice(i + 1, 0, { ...structuredClone(deck.beats[i]!), id: command.newId, title: deck.beats[i]!.title + '（副本）' });
        else deck.beats.splice(i, 1);
        if (deck.beats.length === 0) delete segment.deck;
        else segment.deck = deck;
        break;
      }
    }
  }
  return parseLessonDocument(next);
}

export interface LessonEditHistory {
  past: LessonDocumentV1[];
  future: LessonDocumentV1[];
}
export const emptyLessonHistory = (): LessonEditHistory => ({ past: [], future: [] });
const HISTORY_LIMIT = 16;
export function recordLessonEdit(history: LessonEditHistory, before: LessonDocumentV1): LessonEditHistory {
  return { past: [...history.past, structuredClone(before)].slice(-HISTORY_LIMIT), future: [] };
}
export function lessonHistoryStep(history: LessonEditHistory, current: LessonDocumentV1, direction: 'undo' | 'redo'): { document: LessonDocumentV1; history: LessonEditHistory } | null {
  const source = direction === 'undo' ? history.past : history.future;
  const target = source.at(-1);
  if (!target || target.id !== current.id) return null;
  // Undo/redo is a new durable revision, never a rollback of the concurrency token.
  const document = parseLessonDocument({ ...target, revision: current.revision + 1 });
  return { document, history: direction === 'undo'
    ? { past: history.past.slice(0, -1), future: [...history.future, structuredClone(current)].slice(-HISTORY_LIMIT) }
    : { past: [...history.past, structuredClone(current)].slice(-HISTORY_LIMIT), future: history.future.slice(0, -1) } };
}

/** Each stage run gets a unique deck ID, so delayed presenter commands cannot
 * target a later activation of the same model or segment. */
export function buildLessonRunDeck(segment: LessonSegment, runId: string): StoryDeck {
  const deck = materializeLessonDeck(segment);
  return deck ? { ...deck, id: runId, title: segment.label }
    : { id: runId, modelId: segment.scene.modelId, title: segment.label, beats: [{
      id: 'scene', title: segment.label, caption: segment.label, speakerNotes: '',
      paramPatch: { ...segment.scene.params }, paramTweenMs: 0, simAction: 'reset-pause',
      layerOverrides: { visibleLayerIds: segment.scene.visibleLayers?.slice(), referenceFrameId: segment.scene.activeFrameId ?? 'ground' }
    }] };
}

export function canCaptureLessonBeat(segment: LessonSegment, current: SceneDSL): boolean {
  return segment.scene.modelId === current.modelId && (segment.deck?.beats.length ?? 0) < LESSON_LIMITS.beatsPerSegment;
}
