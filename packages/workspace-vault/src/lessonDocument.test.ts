import { describe, expect, it } from 'vitest';
import { strToU8, zipSync, unzipSync, strFromU8 } from 'fflate';
import type { SceneDSL } from '@physforge/sim-sdk';
import { WorkspaceVaultStore, migrateVaultSceneToLesson, parseLessonDocument, validateLessonModels, migrateLegacySceneToLesson, type LessonDocumentV1, type LessonModel, type VaultRecord } from './index.js';

const plugin: LessonModel = {
  meta: { id: 'test-model', title: 'Fixture', textbookRef: 'Fixture', curriculumTags: ['物理观念'], difficulty: '基础新授', version: '1.0.0' },
  paramSchema: [{ key: 'mass', kind: 'number', label: 'Mass', defaultValue: 2, min: 1, max: 10, step: 1 },
    { key: 'mode', kind: 'select', label: 'Mode', defaultValue: 'a', options: [{ label: 'A', value: 'a' }, { label: 'B', value: 'b' }] },
    { key: 'friction', kind: 'boolean', label: 'Friction', defaultValue: false }],
  presets: [], layers: [{ id: 'main', label: 'Main', defaultVisible: true }], telemetryChannels: [],
  engine: { createInitialState: () => ({ t: 0 }), step: (state) => ({ nextState: state, events: [] }), computeObservables: () => ({ t: 0 }) },
  renderCanvas: () => {}
};
const other: LessonModel = { ...plugin, meta: { ...plugin.meta, id: 'other-model' }, paramSchema: [{ key: 'voltage', kind: 'number', label: 'Voltage', defaultValue: 3, min: 0, max: 12, step: 1 }] };
const resolveModel = async (id: string) => id === 'test-model' || id === 'legacy-model' ? plugin : id === 'other-model' ? other : undefined;
const validator = (raw: unknown) => validateLessonModels(raw, resolveModel);
function sample(): LessonDocumentV1 {
  return { schemaVersion: '1.0', id: 'lesson-one', title: '跨模型课堂', revision: 1, objectives: ['观察变量'],
    segments: [
      { id: 's1', label: '力学', scene: { schemaVersion: '2.0', modelId: 'test-model', params: { mass: 4, mode: 'a', friction: false }, visibleLayers: ['main'], activeFrameId: 'ground' },
        deck: { id: 'deck-one', modelId: 'test-model', title: '课件', beats: [{ id: 'b1', title: '比较', caption: '公开字幕', speakerNotes: '教师提词', paramPatch: { mass: 6 }, simAction: 'reset-pause', camera: { view2D: { centerX: 0, centerY: 0, zoom: 1 } } }] } },
      { id: 's2', label: '电学', scene: { schemaVersion: '2.0', modelId: 'other-model', params: { voltage: 5 } } }
    ] };
}
const record = (id: string, title = id): VaultRecord => ({ id, title, modelId: 'test-model', kind: 'scene', source: 'user', updatedAt: '2026-11-29T00:00:00Z', tags: [], payload: { params: { mass: 3 } } });
function archive(records: unknown[], count = records.length, schemaVersion = '2.0'): Uint8Array {
  return zipSync({ 'manifest.json': strToU8(JSON.stringify({ schemaVersion, recordCount: count })), ...Object.fromEntries(records.map((r, i) => [`records/${i}.json`, strToU8(JSON.stringify(r))])) });
}

describe('versioned cross-model lesson documents', () => {
  it('copies stable segment and beat IDs, preserves snapshots and private notes, and keeps models separate', async () => {
    const original = sample();
    const valid = await validator(original);
    original.segments[0]!.scene.params.mass = 9;
    original.segments[0]!.deck!.beats[0]!.speakerNotes = 'changed';
    expect(valid.segments[0]!.scene.params.mass).toBe(4);
    expect(valid.segments[0]!.deck!.beats[0]!.speakerNotes).toBe('教师提词');
    expect(valid.segments[1]!.scene.params).toEqual({ voltage: 5 });
    expect(parseLessonDocument(JSON.parse(JSON.stringify(valid)))).toEqual(valid);
  });
  it('rejects duplicate IDs, foreign decks, malformed camera and nonfinite values', () => {
    const duplicate = sample(); duplicate.segments[1]!.id = 's1';
    expect(() => parseLessonDocument(duplicate)).toThrow(/duplicate ID/);
    const foreign = sample(); foreign.segments[0]!.deck!.modelId = 'other-model';
    expect(() => parseLessonDocument(foreign)).toThrow(/another model/);
    const camera = sample(); camera.segments[0]!.deck!.beats[0]!.camera!.view2D!.zoom = -1;
    expect(() => parseLessonDocument(camera)).toThrow(/finite number/);
    const nonfinite = sample(); nonfinite.segments[0]!.scene.params.mass = Infinity;
    expect(() => parseLessonDocument(nonfinite)).toThrow(/finite number/);
    const injected = sample(); Object.defineProperty(injected.segments[0]!.scene.params, '__proto__', { value: 1, enumerable: true });
    expect(() => parseLessonDocument(injected)).toThrow(/stable ID/);
  });
  it('rejects missing, unknown, out-of-range, noncanonical and cross-model parameters without clamping', async () => {
    const missing = sample(); delete missing.segments[0]!.scene.params.mass;
    await expect(validator(missing)).rejects.toThrow(/missing a parameter/);
    const unknown = sample(); unknown.segments[0]!.scene.params.voltage = 2;
    await expect(validator(unknown)).rejects.toThrow(/unknown model parameter/);
    const outside = sample(); outside.segments[0]!.scene.params.mass = 100;
    await expect(validator(outside)).rejects.toThrow(/finite number/);
    const invalidSelect = sample(); invalidSelect.segments[0]!.scene.params.mode = 'c';
    await expect(validator(invalidSelect)).rejects.toThrow(/select/);
    const alias = sample(); alias.segments[1]!.scene.modelId = 'legacy-model';
    await expect(validator(alias)).rejects.toThrow(/non-canonical/);
    const beat = sample(); beat.segments[0]!.deck!.beats[0]!.paramPatch = { voltage: 3 };
    await expect(validator(beat)).rejects.toThrow(/unknown model parameter/);
  });
  it('checks model-local layers and frames; migrates old partial values into a canonical snapshot without touching the old asset', async () => {
    const wrong = sample(); wrong.segments[0]!.scene.visibleLayers = ['foreign'];
    await expect(validator(wrong)).rejects.toThrow(/unknown layer/);
    const wrongFrame = sample(); wrongFrame.segments[0]!.scene.activeFrameId = 'foreign';
    await expect(validator(wrongFrame)).rejects.toThrow(/unknown frame/);
    const legacy: SceneDSL = { schemaVersion: '2.0', modelId: 'legacy-model', params: { mass: 8 } };
    const migrated = await migrateLegacySceneToLesson(legacy, { id: 'migration', title: '旧预设' }, resolveModel);
    expect(migrated.segments[0]!.scene).toMatchObject({ modelId: 'test-model', params: { mass: 8, mode: 'a', friction: false }, activeFrameId: 'ground', visibleLayers: ['main'] });
    expect(legacy).toEqual({ schemaVersion: '2.0', modelId: 'legacy-model', params: { mass: 8 } });
    const old = record('legacy-preset');
    const oldCopy = structuredClone(old);
    expect((await migrateVaultSceneToLesson(old, { id: 'migrated-vault', title: '旧收藏' }, resolveModel)).segments[0]!.scene.params.mass).toBe(3);
    expect(old).toEqual(oldCopy);
  });
});

describe('Vault lesson persistence and all-or-nothing archives', () => {
  it('requires a validator, saves copies, reports memory fallback, and roundtrips a version 2.1 archive', async () => {
    const withoutValidator = new WorkspaceVaultStore();
    await expect(withoutValidator.saveLesson(sample())).rejects.toThrow(/validator/);
    const store = new WorkspaceVaultStore({ validateLesson: validator });
    const lesson = sample();
    const saved = await store.saveLesson(lesson);
    expect(saved.persistence).toBe('memory');
    lesson.segments[0]!.scene.params.mass = 10;
    expect((await store.readLesson(lesson.id))?.segments[0]!.scene.params.mass).toBe(4);
    const bytes = await store.exportZipBytes();
    const files = unzipSync(bytes);
    expect(JSON.parse(strFromU8(files['manifest.json']!)).schemaVersion).toBe('2.1');
    const restored = new WorkspaceVaultStore({ validateLesson: validator });
    await restored.importZipBytes(bytes);
    expect(await restored.readLesson(lesson.id)).toEqual(sample());
    await expect(withoutValidator.importZipBytes(bytes)).rejects.toThrow(/validator/);
    expect(await withoutValidator.listAll()).toEqual([]);
  });
  it('rejects malformed records, manifest count mismatch, duplicate IDs, version mismatch, and conflicts before any write', async () => {
    const store = new WorkspaceVaultStore({ validateLesson: validator });
    await store.put(record('existing'));
    for (const bytes of [
      archive([record('first'), { invalid: true }]),
      archive([record('first')], 2),
      archive([record('first'), record('first')]),
      archive([record('first'), record('existing', 'changed')]),
      zipSync({ 'records/a.json': strToU8(JSON.stringify(record('first'))) }),
      zipSync({ 'manifest.json': strToU8(JSON.stringify({ schemaVersion: '2.0', recordCount: 1 })), '../outside.json': strToU8('{}') })
    ]) {
      await expect(store.importZipBytes(bytes)).rejects.toThrow();
      expect((await store.listAll()).map(r => r.id)).toEqual(['existing']);
    }
    const lesson = (await store.saveLesson(sample())).record;
    await expect(store.importZipBytes(archive([record('first'), lesson]))).rejects.toThrow(/2.1/);
    expect((await store.listAll()).some(r => r.id === 'first')).toBe(false);
  });
  it('prevents stale drafts from silently replacing the latest revision', async () => {
    const store = new WorkspaceVaultStore({ validateLesson: validator });
    await store.saveLesson(sample());
    await expect(store.saveLesson(sample())).rejects.toThrow(/revision conflict/);
    const edited = { ...sample(), title: '新版课件', revision: 2 };
    await store.saveLesson(edited, 1);
    await expect(store.saveLesson({ ...sample(), revision: 2 }, 1)).rejects.toThrow(/revision conflict/);
    expect((await store.readLesson(sample().id))?.title).toBe('新版课件');
  });
  it('keeps legacy 2.0 archives, avoids colliding sanitized filenames, and imports the same backup idempotently', async () => {
    const store = new WorkspaceVaultStore();
    await store.put(record('a:b')); await store.put(record('a_b'));
    const bytes = await store.exportZipBytes();
    const files = unzipSync(bytes);
    expect(JSON.parse(strFromU8(files['manifest.json']!)).schemaVersion).toBe('2.0');
    expect(Object.keys(files)).toHaveLength(3);
    const restored = new WorkspaceVaultStore();
    await restored.importZipBytes(bytes); await restored.importZipBytes(bytes);
    expect((await restored.listAll()).map(r => r.id).sort()).toEqual(['a:b', 'a_b']);
    await restored.importZipBytes(archive([record('old-id')]));
    expect((await restored.listAll()).map(r => r.id)).toContain('old-id');
  });
});
