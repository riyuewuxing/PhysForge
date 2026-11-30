import { LESSON_LIMITS, parseLessonDocument, type LessonDocumentV1 } from './lessonDocument.js';

/** Portable lesson exchange is not executable HTML and contains no Vault credentials.
 * The default public profile omits the two explicitly private note fields.
 * Other authored fields (titles, captions, parameters) are intentionally shared. */
export type LessonVisibility = 'student' | 'teacher';
export interface LessonExchangeV1 {
  kind: 'physforge-lesson';
  formatVersion: '1.0';
  visibility: LessonVisibility;
  lesson: LessonDocumentV1;
}
export const LESSON_EXCHANGE_MAX_BYTES = LESSON_LIMITS.jsonBytes + 1024;
function removeNotes(document: LessonDocumentV1): LessonDocumentV1 {
  for (const segment of document.segments) {
    delete segment.scene.notes;
    for (const beat of segment.deck?.beats ?? []) beat.speakerNotes = '';
  }
  return document;
}
export function createLessonExchange(raw: unknown, visibility: LessonVisibility = 'student'): LessonExchangeV1 {
  if (visibility !== 'student' && visibility !== 'teacher') throw new Error('Unsupported lesson visibility.');
  const lesson = parseLessonDocument(raw);
  return { kind: 'physforge-lesson', formatVersion: '1.0', visibility,
    lesson: visibility === 'student' ? removeNotes(lesson) : lesson };
}
export function encodeLessonExchange(raw: unknown, visibility: LessonVisibility = 'student'): string {
  // Compact JSON respects the same byte budget as the document validator.
  const json = JSON.stringify(createLessonExchange(raw, visibility));
  if (new TextEncoder().encode(json).byteLength > LESSON_EXCHANGE_MAX_BYTES) throw new Error('Lesson exchange exceeds byte budget.');
  return json;
}
export function decodeLessonExchange(json: string): LessonExchangeV1 {
  if (new TextEncoder().encode(json).byteLength > LESSON_EXCHANGE_MAX_BYTES) throw new Error('Lesson exchange exceeds byte budget.');
  let raw: unknown;
  try { raw = JSON.parse(json); } catch { throw new Error('Invalid lesson JSON.'); }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('Invalid lesson exchange.');
  const value = raw as Record<string, unknown>;
  if (Object.keys(value).some(key => !['kind', 'formatVersion', 'visibility', 'lesson'].includes(key)) ||
      value.kind !== 'physforge-lesson' || value.formatVersion !== '1.0' ||
      (value.visibility !== 'student' && value.visibility !== 'teacher')) throw new Error('Unsupported lesson exchange format.');
  // Even a forged student envelope cannot smuggle its designated private note fields into a student import.
  return createLessonExchange(value.lesson, value.visibility);
}
export function copyImportedLesson(exchange: LessonExchangeV1, newId: string): LessonDocumentV1 {
  const verified = createLessonExchange(exchange.lesson, exchange.visibility);
  return parseLessonDocument({ ...verified.lesson, id: newId, revision: 1 });
}
