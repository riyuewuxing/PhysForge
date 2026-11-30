import { describe, expect, it } from 'vitest';
import { createLessonExchange, encodeLessonExchange, decodeLessonExchange, copyImportedLesson, LESSON_EXCHANGE_MAX_BYTES, type LessonDocumentV1 } from './index.js';

function lesson(): LessonDocumentV1 {
  return { schemaVersion: '1.0', id: 'original', title: '物理课堂', revision: 9, objectives: ['公开目标'],
    segments: [{ id: 's1', label: '实验', scene: { schemaVersion: '2.0', modelId: 'model', params: { mass: 2 }, notes: 'PRIVATE_SCENE' },
      deck: { id: 'd1', modelId: 'model', title: '分镜', beats: [{ id: 'b1', title: '比较', caption: 'PUBLIC_CAPTION',
        speakerNotes: 'PRIVATE_SPEAKER', paramPatch: { mass: 3 }, simAction: 'reset-pause' }] } }] };
}
describe('lesson exchange privacy and isolation', () => {
  it('shares student content by default without either private field or mutating source', () => {
    const original = lesson();
    const json = encodeLessonExchange(original);
    expect(json).not.toContain('PRIVATE_SCENE');
    expect(json).not.toContain('PRIVATE_SPEAKER');
    expect(json).toContain('PUBLIC_CAPTION');
    const shared = decodeLessonExchange(json);
    expect(shared.visibility).toBe('student');
    expect(shared.lesson.segments[0]?.scene.notes).toBeUndefined();
    expect(shared.lesson.segments[0]?.deck?.beats[0]?.speakerNotes).toBe('');
    expect(original).toEqual(lesson());
  });
  it('teacher exchange preserves full content only on explicit teacher profile; import uses new identity', () => {
    const full = decodeLessonExchange(encodeLessonExchange(lesson(), 'teacher'));
    expect(full.lesson).toEqual(lesson());
    const copied = copyImportedLesson(full, 'new-id');
    expect(copied.id).toBe('new-id');
    expect(copied.revision).toBe(1);
    copied.segments[0]!.scene.params.mass = 99;
    expect(full.lesson.segments[0]!.scene.params.mass).toBe(2);
  });
  it('strips malicious student notes and rejects invalid envelope, version and size', () => {
    const forged = { ...createLessonExchange(lesson(), 'teacher'), visibility: 'student' };
    const shared = decodeLessonExchange(JSON.stringify(forged));
    expect(JSON.stringify(shared)).not.toContain('PRIVATE_');
    expect(() => decodeLessonExchange(JSON.stringify({ ...forged, formatVersion: '2.0' }))).toThrow(/format/);
    expect(() => decodeLessonExchange(JSON.stringify({ ...forged, secret: 'credential' }))).toThrow(/format/);
    expect(() => decodeLessonExchange('x'.repeat(LESSON_EXCHANGE_MAX_BYTES + 1))).toThrow(/budget/);
    expect(() => decodeLessonExchange('<script>alert(1)</script>')).toThrow(/JSON/);
  });
});
