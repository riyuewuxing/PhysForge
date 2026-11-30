import { describe, expect, it } from 'vitest';
import { createDemoLesson, lessonDemoCatalog } from './lessonDemos.js';
import { createLessonExchange } from '@physforge/workspace-vault';
describe('cross-model demo lessons', () => {
  it.each(lessonDemoCatalog.map(x=>x.id))('validates every real preset endpoint in %s', async id => {
    const doc = await createDemoLesson(id, 'test-' + id);
    expect(doc.revision).toBe(1);
    expect(doc.segments).toHaveLength(id === 'electromagnetism-energy' ? 3 : 2);
    expect(new Set(doc.segments.map(s=>s.scene.modelId)).size).toBe(doc.segments.length);
    for (const s of doc.segments) {
      expect(s.deck?.beats).toHaveLength(2);
      expect(s.deck?.beats[0]?.paramPatch).toEqual(s.scene.params);
      expect(s.deck?.beats.every(b=>b.caption.length>0&&b.speakerNotes.length>0)).toBe(true);
    }
    const share = createLessonExchange(doc);
    expect(share.lesson.segments.every(s=>s.deck?.beats.every(b=>b.speakerNotes===''))).toBe(true);
  });
});
