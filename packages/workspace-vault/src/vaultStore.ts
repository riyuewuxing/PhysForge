import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { ParamRecord, SceneDSL } from '@physforge/sim-sdk';
import { parseLessonDocument, migrateLegacySceneToLesson, type LessonDocumentV1, type LessonModelResolver } from './lessonDocument.js';

import { parseExperimentDocument, readExperimentEvidence, type ExperimentDocumentV1 } from './experimentDocument.js';

import {parseIntentEvidenceDocument,readIntentEvidenceDocument,type IntentEvidenceDocumentV1,type IntentEvidenceValidator} from './intentEvidenceDocument.js';

export type VaultItemKind = 'preset' | 'scene' | 'csv' | 'note' | 'lesson' | 'experiment' | 'intent-evidence';

export interface VaultRecord {
  readonly id: string;
  readonly kind: VaultItemKind;
  readonly modelId: string;
  readonly title: string;
  readonly tags: readonly string[];
  readonly updatedAt: string;
  readonly source: 'builtin' | 'user';
  readonly payload: {
    readonly params?: ParamRecord;
    readonly scene?: SceneDSL;
    readonly csvText?: string;
    readonly notes?: string;
    readonly textbookRef?: string;
    readonly lesson?: LessonDocumentV1;
    readonly experiment?: ExperimentDocumentV1;
    readonly intentEvidence?: IntentEvidenceDocumentV1;
  };
}

export interface BuiltinPresetAsset {
  readonly id: string;
  readonly modelId: string;
  readonly title: string;
  readonly tags?: readonly string[];
  readonly textbookRef?: string;
  readonly params: ParamRecord;
  readonly notes?: string;
}

export interface DirectoryHandleLike {
  readonly name: string;
  getFileHandle: (
    name: string,
    options?: { create?: boolean }
  ) => Promise<{
    createWritable: () => Promise<{
      write: (data: string | Uint8Array) => Promise<void>;
      close: () => Promise<void>;
    }>;
    getFile: () => Promise<{ text: () => Promise<string> }>;
  }>;
  values?: () => AsyncIterable<{ kind: string; name: string }>;
}

const DB_NAME = 'physforge-workspace-vault-v2';
const STORE_NAME = 'records';
const DB_VERSION = 1;

function openVaultDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'id' });
      }
    };
    let settled=false;
    req.onsuccess = () => {
      if(settled){req.result.close();return;}
      settled=true;resolve(req.result);
    };
    req.onerror = () => {settled=true;reject(req.error ?? new Error('Failed to open IndexedDB vault.'));};
    req.onblocked = () => {settled=true;reject(new Error('IndexedDB Vault is blocked by another connection.'));};
  });
}

const MAX_RECORDS = 1000;
export const VAULT_ZIP_MAX_BYTES = 32 * 1024 * 1024;
const MAX_ENTRY_BYTES = 8 * 1024 * 1024;
const MAX_EXPANDED_BYTES = 64 * 1024 * 1024;

export interface VaultStoreOptions {
  /** Active release's built-in namespace. Never delete another release's keys. */
  readonly builtinIds?: ReadonlySet<string>;
  /** Must include model-domain and required physics validation at the application boundary. */
  validateLesson?: (raw: unknown) => Promise<LessonDocumentV1>;
  /** Parse historical intent and identify its model; never certify a saved result. */
  validateIntentEvidence?: IntentEvidenceValidator;
}
export type VaultPersistence = 'indexeddb' | 'memory';
function plain(raw: unknown): raw is Record<string, unknown> {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) &&
    (Object.getPrototypeOf(raw) === Object.prototype || Object.getPrototypeOf(raw) === null);
}
function safeParams(raw: unknown): boolean {
  return plain(raw) && Object.entries(raw).every(([key, value]) =>
    !['__proto__', 'prototype', 'constructor'].includes(key) &&
    (typeof value === 'boolean' || typeof value === 'string' || (typeof value === 'number' && Number.isFinite(value))));
}
function normalizeRecord(raw: unknown): VaultRecord | null {
  if (!plain(raw)) return null;
  const kind = raw.kind;
  if (typeof raw.id !== 'string' || !raw.id.trim() || typeof raw.modelId !== 'string' || !raw.modelId.trim() ||
      typeof raw.title !== 'string' || !raw.title.trim() ||
      (kind !== 'preset' && kind !== 'scene' && kind !== 'csv' && kind !== 'note' && kind !== 'lesson' && kind !== 'experiment' && kind !== 'intent-evidence')) return null;
  // Reserve the immutable experiment namespace even for legacy generic put/import.
  if (raw.id.startsWith('experiment:') !== (kind === 'experiment') || raw.id.startsWith('intent-evidence:') !== (kind === 'intent-evidence')) return null;
  const payload = raw.payload === undefined ? {} : raw.payload;
  if (!plain(payload)) return null;
  if (payload.params !== undefined && !safeParams(payload.params)) return null;
  for (const key of ['csvText', 'notes', 'textbookRef']) if (payload[key] !== undefined && typeof payload[key] !== 'string') return null;
  if (payload.scene !== undefined) {
    const scene = payload.scene;
    if (!plain(scene) || scene.schemaVersion !== '2.0' || typeof scene.modelId !== 'string' || !safeParams(scene.params)) return null;
  }
  let lesson: LessonDocumentV1 | undefined;
  if (kind === 'lesson') {
    try { lesson = parseLessonDocument(payload.lesson); } catch { return null; }
    if (raw.id !== 'lesson:' + lesson.id || raw.modelId !== lesson.segments[0]?.scene.modelId || raw.title !== lesson.title ||
      payload.scene !== undefined || payload.params !== undefined) return null;
  } else if (payload.lesson !== undefined) return null;
  let experiment: ExperimentDocumentV1 | undefined;
  if (kind === 'experiment') {
    try { experiment = parseExperimentDocument(payload.experiment); } catch { return null; }
    if (raw.source !== 'user' || raw.id !== 'experiment:' + experiment.id || raw.modelId !== experiment.modelId ||
      raw.title !== experiment.title || raw.updatedAt !== experiment.createdAt || Object.keys(payload).length !== 1) return null;
  } else if (payload.experiment !== undefined) return null;
  let intentEvidence:IntentEvidenceDocumentV1|undefined;
  if(kind==='intent-evidence'){
    try{intentEvidence=parseIntentEvidenceDocument(payload.intentEvidence);}catch{return null;}
    if(raw.source!=='user'||raw.id!=='intent-evidence:'+intentEvidence.id||raw.modelId!==intentEvidence.modelId||
      raw.title!==intentEvidence.title||raw.updatedAt!==intentEvidence.createdAt||Object.keys(payload).length!==1)return null;
  }else if(payload.intentEvidence!==undefined)return null;
  if (raw.tags !== undefined && (!Array.isArray(raw.tags) || raw.tags.some(tag => typeof tag !== 'string'))) return null;
  return {
    id: raw.id, kind, modelId: raw.modelId, title: raw.title,
    tags: Array.isArray(raw.tags) ? [...raw.tags] as string[] : [],
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '1970-01-01T00:00:00.000Z',
    source: raw.source === 'builtin' ? 'builtin' : 'user',
    payload: { ...(structuredClone(payload) as VaultRecord['payload']), ...(lesson ? { lesson } : {}), ...(experiment ? { experiment } : {}), ...(intentEvidence ? {intentEvidence} : {}) }
  };
}
function strictRecord(raw: unknown): VaultRecord {
  const record = normalizeRecord(raw);
  if (!record) throw new Error('Invalid Vault record; no records were imported.');
  return record;
}
function sameRecord(a: VaultRecord, b: VaultRecord): boolean {
  // JSON member order is not a semantic difference.
  function canonical(value: unknown): unknown {
    if (Array.isArray(value)) return value.map(canonical);
    if (plain(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, canonical(value[key])]));
    return value;
  }
  return JSON.stringify(canonical(a)) === JSON.stringify(canonical(b));
}

/** Copy a valid legacy asset into a new lesson without changing the source record. */
export async function migrateVaultSceneToLesson(record: VaultRecord, identity: { id: string; title: string }, resolveModel: LessonModelResolver): Promise<LessonDocumentV1> {
  if (record.kind !== 'scene' && record.kind !== 'preset') throw new Error('Only scene/preset records can become a lesson.');
  const scene = record.payload.scene ?? (record.payload.params ? {
    schemaVersion: '2.0', modelId: record.modelId, title: record.title, params: record.payload.params, notes: record.payload.notes
  } : null);
  if (!scene) throw new Error('Legacy record contains no scene parameters.');
  return migrateLegacySceneToLesson(scene, identity, resolveModel);
}

/**
 * PhysForge 本地教研资产库（IndexedDB 优先 + 内存兜底 + FileSystemAccess + fflate ZIP 导入导出）
 */
export class WorkspaceVaultStore {
  private memoryCache = new Map<string, VaultRecord>();
  // A page must never silently change its source of truth. A transient loss
  // of access to IndexedDB used to "save" to a cache which the next successful
  // read discarded, even between a Save and the immediately following Backup.
  private session: VaultPersistence | null = null;
  get persistence(): VaultPersistence | null { return this.session; }

  private async database(): Promise<IDBDatabase | null> {
    if (this.session === 'memory') return null;
    // The IndexedDB getter itself can throw in a restricted browser context.
    let db: IDBDatabase | null;
    try { db = await openVaultDb(); } catch { db = null; }
    return this.bindSession(db);
  }

  private bindSession(db: IDBDatabase | null): IDBDatabase | null {
    // First settled open wins, including overlapping opens on page start.
    this.session ??= db ? 'indexeddb' : 'memory';
    if (this.session === 'memory') { db?.close(); return null; }
    if (!db) throw new Error('暂时无法访问已连接的本地资料库。请恢复浏览器存储权限后重试，不要关闭页面。');
    return db;
  }

  private rejectedRecords = 0;
  private unavailable = 0;
  get unavailableBuiltinCount():number { return this.unavailable; }
  private inactive(id:unknown):boolean {
    return typeof id==='string' && id.startsWith('builtin:') && !!this.options.builtinIds && !this.options.builtinIds.has(id);
  }
  constructor(private readonly options: VaultStoreOptions = {}) {}
  get rejectedRecordCount(): number { return this.rejectedRecords; }

  private async validateRecord(raw: unknown): Promise<VaultRecord> {
    const record = strictRecord(raw);
    if (record.kind === 'experiment') {
      await readExperimentEvidence(record.payload.experiment,this.options.validateIntentEvidence);
      return record;
    }
    if(record.kind==='intent-evidence'){
      await this.validateStoredIntent(record.payload.intentEvidence);
      return record;
    }
    if (record.kind !== 'lesson') return record;
    if (!this.options.validateLesson) throw new Error('Lesson model validator is required.');
    const lesson = await this.options.validateLesson(record.payload.lesson);
    return strictRecord({ ...record, payload: { ...record.payload, lesson } });
  }

  private async validateStoredIntent(raw:unknown):Promise<IntentEvidenceDocumentV1>{
    if(!this.options.validateIntentEvidence)throw Error('AI evidence validator is required.');
    return readIntentEvidenceDocument(raw,this.options.validateIntentEvidence);
  }

  async listAll(): Promise<VaultRecord[]> {
    const db = await this.database();
    if (!db) {
      return [...this.memoryCache.values()].map(r => structuredClone(r)).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );
    }

    try {
      const records=await new Promise<VaultRecord[]>((resolve,reject)=>{
        const tx=db.transaction(STORE_NAME,'readonly');
        const store=tx.objectStore(STORE_NAME),raw:unknown[]=[];
        let unavailable=0;
        if(this.options.builtinIds){
          // Query only the count for the reserved namespace. Fetch known
          // entries by exact key. No unregistered built-in value is opened.
          const lower=store.getAll(IDBKeyRange.upperBound('builtin:',true));
          const upper=store.getAll(IDBKeyRange.lowerBound('builtin;'));
          const total=store.count(IDBKeyRange.bound('builtin:','builtin;',false,true));
          lower.onsuccess=()=>{for(const r of lower.result)raw.push(r);};
          upper.onsuccess=()=>{for(const r of upper.result)raw.push(r);};
          total.onsuccess=()=>{unavailable+=total.result;};
          for(const id of this.options.builtinIds){
            if(!id.startsWith('builtin:'))continue;
            const request=store.get(id);
            request.onsuccess=()=>{if(request.result!==undefined){unavailable--;raw.push(request.result);}};
          }
        }else{
          const req=store.getAll();req.onsuccess=()=>{for(const r of req.result)raw.push(r);};
        }
        tx.oncomplete=()=>{
          try{
            const list=raw.map(normalizeRecord).filter((item):item is VaultRecord=>item!==null);
            this.unavailable=unavailable;
            this.rejectedRecords=raw.length-list.length;
            resolve(list);
          }catch(error){reject(error);}
        };
        tx.onabort=()=>reject(tx.error??new Error('Vault read aborted.'));
        tx.onerror=()=>reject(tx.error??new Error('Failed to read IndexedDB vault.'));
      });
      this.memoryCache.clear();
      for(const record of records)this.memoryCache.set(record.id,record);
      return records.map(r=>structuredClone(r)).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
    }finally{db.close();}
  }

  /** Write only after validation; resolve on transaction completion, not on request success. */
  private async writeBatch(records: readonly VaultRecord[], rejectConflicts = false, expectedLessonRevision?: number | null): Promise<VaultPersistence> {
    for(const record of records)if(this.inactive(record.id))throw new Error('本版本没有该内置资产。未写入数据。');
    const checkConflict = (record: VaultRecord, previous: VaultRecord | null, exists: boolean) => {
      if (expectedLessonRevision !== undefined) {
        if (expectedLessonRevision === null ? exists : previous?.kind !== 'lesson' || previous.source !== 'user' || previous.payload.lesson?.revision !== expectedLessonRevision) {
          throw new Error('Lesson revision conflict; reopen the latest draft.');
        }
      } else if (rejectConflicts && exists && (!previous || !sameRecord(previous, record))) {
        throw new Error('Vault ID conflict: ' + record.id);
      }
    };
    const db = await this.database();
    if (!db) {
      for (const record of records) {
        const previous = this.memoryCache.get(record.id);
        checkConflict(record, previous ?? null, previous !== undefined);
      }
      for (const record of records) this.memoryCache.set(record.id, structuredClone(record));
      return 'memory';
    }
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        let conflict: Error | undefined;
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(conflict ?? tx.error ?? new Error('Vault write aborted.'));
        tx.onerror = () => reject(conflict ?? tx.error ?? new Error('Vault write failed.'));
        for (const record of records) {
          if (!rejectConflicts && expectedLessonRevision === undefined) { store.put(record); continue; }
          const req = store.get(record.id);
          req.onsuccess = () => {
            if (conflict) return;
            try {
              checkConflict(record, req.result === undefined ? null : normalizeRecord(req.result), req.result !== undefined);
              store.put(record);
            } catch (error) {
              conflict = error instanceof Error ? error : new Error(String(error));
              tx.abort();
            }
          };
        }
      });
      for (const record of records) this.memoryCache.set(record.id, structuredClone(record));
      return 'indexeddb';
    } finally { db.close(); }
  }

  async put(record: VaultRecord): Promise<void> {
    if (record.kind === 'lesson') throw new Error('Use saveLesson for revision-safe lesson writes.');
    if (record.kind === 'experiment') throw new Error('Use saveExperiment for immutable experiment writes.');
    if(record.kind==='intent-evidence')throw Error('Use saveIntentEvidence for immutable AI evidence writes.');
    await this.writeBatch([await this.validateRecord(record)]);
  }

  /** Save a lesson with explicit persistence result. Draft IDs and revision are caller-owned. */
  async saveLesson(raw: unknown, expectedRevision: number | null = null): Promise<{ record: VaultRecord; persistence: VaultPersistence }> {
    const document = parseLessonDocument(raw);
    if (document.revision !== (expectedRevision === null ? 1 : expectedRevision + 1)) throw new Error('Invalid next lesson revision.');
    const record = await this.validateRecord({
      id: 'lesson:' + document.id, kind: 'lesson', modelId: document.segments[0]!.scene.modelId,
      title: document.title, source: 'user', tags: ['lesson'], updatedAt: new Date().toISOString(), payload: { lesson: document }
    });
    const persistence = await this.writeBatch([record], false, expectedRevision);
    return { record: structuredClone(record), persistence };
  }

  async readLesson(id: string): Promise<LessonDocumentV1 | null> {
    const record = (await this.listAll()).find(r => r.id === 'lesson:' + id && r.kind === 'lesson');
    if (!record) return null;
    return (await this.validateRecord(record)).payload.lesson ?? null;
  }

  /** Immutable experiment snapshot. A conflicting ID never overwrites existing evidence. */
  async saveExperiment(raw: unknown): Promise<{record:VaultRecord;persistence:VaultPersistence}> {
    const document=parseExperimentDocument(raw);
    const record=await this.validateRecord({
      id:'experiment:'+document.id,kind:'experiment',modelId:document.modelId,title:document.title,
      source:'user',tags:['experiment',document.evidenceKind],updatedAt:document.createdAt,payload:{experiment:document}
    });
    const persistence=await this.writeBatch([record],true);
    return {record:structuredClone(record),persistence};
  }

  /** Store a fresh editable lesson and its historical input evidence together.
   * Both are validated before the transaction. Storage does not certify the lesson
   * or assert that its subsequent revisions match the source. */
  async saveIntentLessonPair(rawLesson:unknown,rawEvidence:unknown):Promise<{lesson:LessonDocumentV1;evidence:IntentEvidenceDocumentV1;persistence:VaultPersistence}>{
    const lesson=parseLessonDocument(rawLesson),evidence=parseIntentEvidenceDocument(rawEvidence);
    if(lesson.revision!==1||lesson.segments.length!==1||lesson.segments[0]!.scene.modelId!==evidence.modelId)
      throw Error('AI lesson source identity or initial revision mismatch.');
    const lessonRecord=await this.validateRecord({
      id:'lesson:'+lesson.id,kind:'lesson',modelId:evidence.modelId,title:lesson.title,
      source:'user',tags:['lesson'],updatedAt:evidence.createdAt,payload:{lesson}
    });
    const evidenceRecord=await this.validateRecord({
      id:'intent-evidence:'+evidence.id,kind:'intent-evidence',modelId:evidence.modelId,title:evidence.title,
      source:'user',tags:['AI','独立验证证据'],updatedAt:evidence.createdAt,payload:{intentEvidence:evidence}
    });
    const persistence=await this.writeBatch([lessonRecord,evidenceRecord],true);
    return {lesson:structuredClone(lessonRecord.payload.lesson!),evidence:structuredClone(evidence),persistence};
  }

  /** Save a new historical snapshot, never replace an existing ID. */
  async saveIntentEvidence(raw:unknown):Promise<{record:VaultRecord;persistence:VaultPersistence}>{
    const document=parseIntentEvidenceDocument(raw);
    const record=await this.validateRecord({
      id:'intent-evidence:'+document.id,kind:'intent-evidence',modelId:document.modelId,title:document.title,
      source:'user',tags:['AI','独立验证证据'],updatedAt:document.createdAt,payload:{intentEvidence:document}
    });
    const persistence=await this.writeBatch([record],true);
    return {record:structuredClone(record),persistence};
  }

  private async readRawRecord(key:string):Promise<{raw:unknown;persistence:VaultPersistence}>{
    const db=await this.database();
    if(!db)return {raw:this.memoryCache.get(key),persistence:'memory'};
    try{
      const raw=await new Promise<unknown>((resolve,reject)=>{
        const tx=db.transaction(STORE_NAME,'readonly');
        const req=tx.objectStore(STORE_NAME).get(key);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error??new Error('Vault record read aborted.'));
        tx.onerror=()=>reject(tx.error??new Error('Vault record read failed.'));
      });
      return {raw,persistence:'indexeddb'};
    }finally{db.close();}
  }
  async openIntentEvidence(id:string):Promise<{document:IntentEvidenceDocumentV1;persistence:VaultPersistence}|null>{
    const {raw,persistence}=await this.readRawRecord('intent-evidence:'+id);
    if(raw===undefined)return null;
    const record=strictRecord(raw);
    if(record.kind!=='intent-evidence'||!record.payload.intentEvidence)throw Error('Invalid AI evidence record.');
    return {document:await this.validateStoredIntent(record.payload.intentEvidence),persistence};
  }

  /** Read only the requested snapshot. Integrity is checked once, before use.
   * A fallback cache read is explicitly identified as memory, not disk. */
  async openExperiment(id:string):Promise<{document:ExperimentDocumentV1;evidence:unknown;persistence:VaultPersistence}|null>{
    const {raw,persistence}=await this.readRawRecord('experiment:'+id);
    if(raw===undefined)return null;
    const record=strictRecord(raw);
    if(record.kind!=='experiment'||!record.payload.experiment)throw new Error('Invalid experiment record.');
    const document=record.payload.experiment;
    const evidence=await readExperimentEvidence(document,this.options.validateIntentEvidence);
    return {document,evidence,persistence};
  }

  async readExperiment(id:string):Promise<ExperimentDocumentV1|null>{
    return (await this.openExperiment(id))?.document??null;
  }

  private async validateImport(rawRecords: readonly unknown[]): Promise<VaultRecord[]> {
    if (rawRecords.length > MAX_RECORDS) throw new Error('Vault record count exceeds limit.');
    const records: VaultRecord[] = [];
    const ids = new Set<string>();
    for (const raw of rawRecords) {
      const record = await this.validateRecord(raw);
      if (ids.has(record.id)) throw new Error('Duplicate Vault ID: ' + record.id);
      ids.add(record.id);
      records.push(record);
    }
    return records;
  }

  async remove(id: string): Promise<void> {
    if(this.inactive(id))throw new Error('其他版本内置资产保留在原库，不可删除。');
    const db = await this.database();
    if (!db) { this.memoryCache.delete(id); return; }
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error ?? new Error('Vault deletion aborted.'));
        tx.onerror = () => reject(tx.error ?? new Error('Vault deletion failed.'));
        tx.objectStore(STORE_NAME).delete(id);
      });
      this.memoryCache.delete(id);
    } finally { db.close(); }
  }

  /**
   * 自动合入仓库内置 `content/presets/` 教研预设，不覆盖用户同名二次修改记录
   */
  async mergeBuiltinAssets(assets: readonly BuiltinPresetAsset[]): Promise<number> {
    const existing = await this.listAll();
    const existingMap = new Map(existing.map((r) => [r.id, r]));
    let importedCount = 0;
    const changed: VaultRecord[] = [];

    for (const asset of assets) {
      const id = `builtin:${asset.modelId}:${asset.id}`;
      const prev = existingMap.get(id);
      if (prev && prev.source === 'user') {
        continue;
      }
      const rec: VaultRecord = {
        id,
        kind: 'preset',
        modelId: asset.modelId,
        title: asset.title,
        tags: asset.tags ?? [],
        updatedAt: prev?.updatedAt ?? '2026-11-22T00:00:00.000Z',
        source: 'builtin',
        payload: {
          params: asset.params,
          notes: asset.notes,
          textbookRef: asset.textbookRef
        }
      };
      if (!prev || !sameRecord(prev, rec)) changed.push(await this.validateRecord(rec));
      importedCount += 1;
    }

    if (changed.length) await this.writeBatch(changed);
    return importedCount;
  }

  /**
   * 利用 fflate 将资产库全部（或指定）条目打包为标准 ZIP 二进制压缩包
   */
  async exportZipBytes(filterIds?: ReadonlySet<string>): Promise<Uint8Array> {
    const all = await this.listAll();
    if(!filterIds&&this.rejectedRecords)throw new Error('Complete backup blocked: isolated malformed Vault records remain.');
    const selected = filterIds ? all.filter((r) => filterIds.has(r.id)) : all;
    if(filterIds&&selected.length!==filterIds.size)throw new Error('Selected Vault records are missing or malformed.');

    if (selected.length > MAX_RECORDS) throw new Error('Vault record count exceeds limit.');
    const files: Record<string, Uint8Array> = {
      'manifest.json': strToU8(
        JSON.stringify(
          {
            schemaVersion: selected.some(r=>r.payload.experiment?.sourceIntent) ? '2.5' : selected.some(r=>r.kind==='intent-evidence') ? '2.4' : selected.some(r => r.payload.experiment?.evidenceKind==='fft-spectrum') ? '2.3' : selected.some(r => r.kind === 'experiment') ? '2.2' : selected.some(r => r.kind === 'lesson') ? '2.1' : '2.0',
            exportedAt: new Date().toISOString(),
            recordCount: selected.length
          },
          null,
          2
        )
      )
    };

    // The importer counts the manifest too. Never produce a backup which
    // crosses its expansion limit only when it is needed for recovery.
    let total = files['manifest.json']!.byteLength;
    for (const [index, rec] of selected.entries()) {
      if (rec.kind === 'experiment') await readExperimentEvidence(rec.payload.experiment,this.options.validateIntentEvidence);
      if(rec.kind==='intent-evidence')await this.validateStoredIntent(rec.payload.intentEvidence);
      const bytes = strToU8(JSON.stringify(rec, null, 2));
      total += bytes.byteLength;
      if (bytes.byteLength > MAX_ENTRY_BYTES || total > MAX_EXPANDED_BYTES) throw new Error('Vault export exceeds size limit.');
      files[`records/${String(index).padStart(6, '0')}.json`] = bytes;
    }
    const zip = zipSync(files, { level: 6 });
    if (zip.byteLength > VAULT_ZIP_MAX_BYTES) throw new Error('Vault ZIP exceeds compressed size limit.');
    return zip;
  }

  /**
   * 解析 fflate ZIP 压缩包并合并恢复进入 Vault
   */
  async importZipBytes(zipBytes: Uint8Array): Promise<VaultRecord[]> {
    return (await this.restoreZip(zipBytes,false)).records;
  }

  /** Explicit UI restore of this release's records. Counts omitted resources,
   * never mutates the incoming ZIP and never skips a user's own record. */
  async restoreZip(zipBytes: Uint8Array, currentOnly:boolean): Promise<{records:VaultRecord[];unavailable:number}> {
    if (zipBytes.byteLength > VAULT_ZIP_MAX_BYTES) throw new Error('Vault ZIP exceeds compressed size limit.');
    const names = new Set<string>();
    let expanded = 0;
    const extracted = unzipSync(zipBytes, { filter: file => {
      if (file.name !== 'manifest.json' && !/^records\/[a-zA-Z0-9._-]+\.json$/.test(file.name)) throw new Error('Unexpected Vault ZIP entry.');
      if (names.has(file.name)) throw new Error('Duplicate Vault ZIP entry.');
      names.add(file.name);
      expanded += file.originalSize;
      if (names.size > MAX_RECORDS + 1 || file.originalSize > MAX_ENTRY_BYTES || expanded > MAX_EXPANDED_BYTES) throw new Error('Vault ZIP exceeds expanded size limit.');
      return true;
    } });
    const manifestBytes = extracted['manifest.json'];
    if (!manifestBytes) throw new Error('Missing Vault manifest.');
    const manifest: unknown = JSON.parse(strFromU8(manifestBytes));
    if (!plain(manifest) || (manifest.schemaVersion !== '2.0' && manifest.schemaVersion !== '2.1' && manifest.schemaVersion !== '2.2' && manifest.schemaVersion !== '2.3' && manifest.schemaVersion !== '2.4' && manifest.schemaVersion !== '2.5') ||
      typeof manifest.recordCount !== 'number' || !Number.isSafeInteger(manifest.recordCount) || manifest.recordCount < 0 ||
      manifest.recordCount !== names.size - 1) throw new Error('Invalid Vault manifest/count.');
    const rawRecords = Object.entries(extracted).filter(([name]) => name !== 'manifest.json').map(([, bytes]) => JSON.parse(strFromU8(bytes)) as unknown);
    if(currentOnly){
      // Enforce archive uniqueness even for inactive entries, rather than
      // allowing filtering to turn duplicate or ambiguous IDs into success.
      const ids=new Set<string>();
      for(const item of rawRecords){
        if(!plain(item)||typeof item.id!=='string'||!item.id)throw new Error('Invalid Vault record ID.');
        if(ids.has(item.id))throw new Error('Duplicate Vault ID: '+item.id);
        ids.add(item.id);
      }
    }
    const recognized = currentOnly ? rawRecords.filter(row=>!(plain(row)&&row.source==='builtin'&&
      row.kind==='preset'&&this.inactive(row.id))) : rawRecords;
    const records = await this.validateImport(recognized);
    if (manifest.schemaVersion === '2.0' && records.some(r => r.kind === 'lesson')) throw new Error('Lesson requires Vault archive 2.1 or later.');
    if (manifest.schemaVersion !== '2.2' && manifest.schemaVersion !== '2.3' && manifest.schemaVersion !== '2.4' && manifest.schemaVersion !== '2.5' && records.some(r => r.kind === 'experiment')) throw new Error('Experiment requires Vault archive 2.2 or later.');
    if (manifest.schemaVersion !== '2.3' && manifest.schemaVersion !== '2.4' && manifest.schemaVersion !== '2.5' && records.some(r=>r.payload.experiment?.evidenceKind==='fft-spectrum')) throw new Error('FFT evidence requires Vault archive 2.3.');
    if(manifest.schemaVersion!=='2.4'&&manifest.schemaVersion!=='2.5'&&records.some(r=>r.kind==='intent-evidence'))throw Error('AI evidence requires Vault archive 2.4.');
    if(manifest.schemaVersion!=='2.5'&&records.some(r=>r.payload.experiment?.sourceIntent))throw Error('Linked AI sweep requires Vault archive 2.5.');
    await this.writeBatch(records, true);
    return {records,unavailable:rawRecords.length-records.length};
  }

  /**
   * 可选：将全库快照同步写入 FileSystemAccess API 本地教学目录
   */
  async syncToDirectoryHandle(dirHandle: DirectoryHandleLike): Promise<number> {
    const all = await this.listAll();
    if(this.rejectedRecords)throw new Error('Complete backup blocked: isolated malformed Vault records remain.');
    for (const record of all){
      if(record.kind==='experiment')await readExperimentEvidence(record.payload.experiment,this.options.validateIntentEvidence);
      if(record.kind==='intent-evidence')await this.validateStoredIntent(record.payload.intentEvidence);
    }
    const fileHandle = await dirHandle.getFileHandle('physforge-vault-snapshot.json', {
      create: true
    });
    const writable = await fileHandle.createWritable();
    await writable.write(JSON.stringify(all, null, 2));
    await writable.close();
    return all.length;
  }

  /**
   * 可选：从 FileSystemAccess API 本地教学目录读取并合入资产快照
   */
  async loadFromDirectoryHandle(dirHandle: DirectoryHandleLike): Promise<VaultRecord[]> {
    const fileHandle = await dirHandle.getFileHandle('physforge-vault-snapshot.json');
    const file = await fileHandle.getFile();
    const parsed: unknown = JSON.parse(await file.text());
    if (!Array.isArray(parsed)) throw new Error('Invalid Vault directory snapshot.');
    const imported = await this.validateImport(parsed);
    await this.writeBatch(imported, true);
    return imported;
  }
}
