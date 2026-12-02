import { describe, expect, it } from 'vitest';
import type { LessonDocumentV1 } from '@physforge/workspace-vault';
import { applyLessonEdit, buildLessonRunDeck, emptyLessonHistory, lessonHistoryStep, materializeLessonDeck, recordLessonEdit } from './lessonEditing.js';
const sample = (): LessonDocumentV1 => ({ schemaVersion: '1.0', id: 'lesson-a', title: '课堂', revision: 4, objectives: [],
  segments: [
    { id: 's1', label: '第一段', scene: { schemaVersion: '2.0', modelId: 'model-a', params: { mass: 2, friction: false }, visibleLayers: ['main'], activeFrameId: 'ground' },
      deck: { id: 'deck-a', modelId: 'model-a', title: '分镜', beats: [
        { id: 'b1', title: '第一镜', caption: '公开', speakerNotes: '私密', paramPatch: { mass: 3 } },
        { id: 'b2', title: '第二镜', caption: '比较', speakerNotes: '', paramPatch: { friction: true } }
      ] } },
    { id: 's2', label: '第二段', scene: { schemaVersion: '2.0', modelId: 'model-b', params: { voltage: 5 } } }
  ] });
describe('lesson editing and history', () => {
  it('reorders, copies and deletes stable segments without sharing mutable snapshots', () => {
    const original = sample();
    const moved = applyLessonEdit(original, { kind: 'move-segment', segmentId: 's2', delta: -1 });
    expect(moved.segments.map(s=>s.id)).toEqual(['s2','s1']);
    const copied = applyLessonEdit(moved, { kind: 'copy-segment', segmentId: 's1', newId: 's3' });
    expect(copied.segments[2]?.deck?.id).toBe('s3:deck');
    copied.segments[2]!.scene.params.mass = 99;
    expect(original.segments[0]!.scene.params.mass).toBe(2);
    expect(applyLessonEdit(copied, { kind: 'remove-segment', segmentId: 's3' }).segments.map(s=>s.id)).toEqual(['s2','s1']);
    const single = applyLessonEdit(original, { kind: 'remove-segment', segmentId: 's2' });
    expect(() => applyLessonEdit(single, { kind: 'remove-segment', segmentId: 's1' })).toThrow(/至少/);
  });
  it('materializes partial beat params before reorder and rejects cross-model capture', () => {
    const original = sample();
    expect(materializeLessonDeck(original.segments[0]!)?.beats[1]?.paramPatch).toEqual({ mass: 3, friction: true });
    const moved = applyLessonEdit(original, { kind: 'move-beat', segmentId: 's1', beatId: 'b2', delta: -1 });
    expect(moved.segments[0]?.deck?.beats[0]?.paramPatch).toEqual({ mass: 3, friction: true });
    expect(moved.segments[0]?.deck?.beats[1]?.paramPatch).toEqual({ mass: 3, friction: false });
    expect(() => applyLessonEdit(original, { kind: 'capture-beat', segmentId: 's1', beatId: 'new', scene: original.segments[1]!.scene })).toThrow(/所属模型/);
    const captured = applyLessonEdit(original, { kind: 'capture-beat', segmentId: 's1', beatId: 'new', scene: { ...original.segments[0]!.scene, params: { mass: 7, friction: true } } });
    expect(captured.segments[0]?.deck?.beats[2]?.paramPatch).toEqual({ mass: 7, friction: true });
    expect(captured.segments[0]?.deck?.beats[2]?.simAction).toBe('reset-pause');
  });
  it('keeps monotonic revisions through undo and redo', () => {
    const before = sample();
    const edited = { ...applyLessonEdit(before,{kind:'label',segmentId:'s1',label:'新标题'}), revision: 5 };
    const history = recordLessonEdit(emptyLessonHistory(), before);
    const undone = lessonHistoryStep(history, edited, 'undo')!;
    expect(undone.document.revision).toBe(6);
    expect(undone.document.segments[0]?.label).toBe('第一段');
    const redone = lessonHistoryStep(undone.history, undone.document, 'redo')!;
    expect(redone.document.revision).toBe(7);
    expect(redone.document.segments[0]?.label).toBe('新标题');
    expect(recordLessonEdit(undone.history, undone.document).future).toEqual([]);
  });
  it('uses unique run IDs and preserves private notes separately from caption', () => {
    const segment = sample().segments[0]!;
    const first = buildLessonRunDeck(segment, 'run-1');
    const second = buildLessonRunDeck(segment, 'run-2');
    expect(first.id).not.toBe(second.id);
    expect(first.beats[0]?.caption).toBe('公开');
    expect(first.beats[0]?.speakerNotes).toBe('私密');
    const fallback = buildLessonRunDeck(sample().segments[1]!, 'run-3');
    expect(fallback.beats[0]?.speakerNotes).toBe('');
    expect(fallback.beats[0]?.paramPatch).toEqual({ voltage: 5 });
  });
});

it('persists captured camera independently of the caller and rejects invalid zoom', () => {
  const original = sample(), scene = original.segments[0]!.scene;
  const camera = { view2D: { centerX: 2, centerY: -1, zoom: 1.25 }, durationMs: 0 };
  const result = applyLessonEdit(original, { kind: 'capture-beat', segmentId: 's1', beatId: 'new', scene, camera });
  camera.view2D.zoom = 2;
  expect(result.segments[0]?.deck?.beats[2]?.camera?.view2D?.zoom).toBe(1.25);
  expect(() => applyLessonEdit(original, { kind: 'capture-beat', segmentId: 's1', beatId: 'bad', scene,
    camera: { view2D: { centerX: 0, centerY: 0, zoom: -1 } } })).toThrow();
});
