import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, FolderSync, Plus, Search, Upload, X } from 'lucide-react';
import { validateLessonForUse } from '../lessons/lessonValidation.js';
import { sharedVaultStore } from '../lessons/workspaceVault.js';
import { LessonEditorPanel } from '../lessons/LessonEditorPanel.js';
import { createDemoLesson, lessonDemoCatalog } from '../lessons/lessonDemos.js';
import { applyLessonEdit, emptyLessonHistory, recordLessonEdit, lessonHistoryStep, type LessonEdit } from '../lessons/lessonEditing.js';
import { simulationCatalog } from '@physforge/simulations/catalog';
import type { StoryCameraCapture } from '../presentation/storyCamera.js';
import type { ParamRecord, SceneDSL } from '@physforge/sim-sdk';
import {
  encodeLessonExchange, decodeLessonExchange, copyImportedLesson, LESSON_EXCHANGE_MAX_BYTES, VAULT_ZIP_MAX_BYTES,
  type LessonVisibility,
  searchGlobalEntries,
  type BuiltinPresetAsset,
  type DirectoryHandleLike,
  type GlobalSearchEntry,
  type VaultRecord,
  type LessonDocumentV1
} from '@physforge/workspace-vault';

interface RawContentPresetJson {
  readonly schemaVersion?: '2.0';
  readonly modelId: string;
  readonly presetId?: string;
  readonly title?: string;
  readonly notes?: string;
  readonly params?: ParamRecord;
  readonly preset?: {
    id: string;
    name: string;
    description?: string;
    params: ParamRecord;
  };
}

const rawBuiltinModules = import.meta.glob<RawContentPresetJson>(
  '../../../../content/presets/*.json',
  { eager: true, import: 'default' }
);

const builtinVaultAssets: BuiltinPresetAsset[] = Object.entries(rawBuiltinModules).map(([filePath, entry]) => {
  if (entry.preset) {
    return {
      id: entry.preset.id,
      modelId: entry.modelId,
      title: entry.preset.name,
      tags: [entry.modelId],
      params: entry.preset.params,
      notes: entry.preset.description
    };
  }
  const fallbackId = filePath.split('/').pop()?.replace(/\.json$/, '') ?? entry.modelId;
  return {
    id: entry.presetId ?? fallbackId,
    modelId: entry.modelId,
    title: entry.title ?? entry.modelId,
    tags: [entry.modelId, 'V2-SceneDSL'],
    params: entry.params ?? {},
    notes: entry.notes
  };
});

interface CommandPaletteProps {
  readonly currentModelId: string;
  readonly currentModelTitle: string;
  readonly currentParams: ParamRecord;
  readonly currentLayers: readonly string[];
  readonly currentFrameId: string;
  readonly currentPresetId: string | null;
  readonly onCaptureStoryCamera: StoryCameraCapture;
  readonly onSelectModelPreset: (
    modelId: string,
    presetId?: string,
    overrideParams?: ParamRecord
  ) => void;
  readonly onLaunchLesson: (lesson: LessonDocumentV1, previewSegmentId?: string) => Promise<boolean>;
  readonly onOpenExperiment: (id:string) => void;
  readonly onOpenIntentEvidence:(text:string)=>void;
  readonly onClose: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  currentModelId,
  currentModelTitle,
  currentParams,
  currentLayers,
  currentFrameId,
  currentPresetId,
  onCaptureStoryCamera,
  onSelectModelPreset,
  onLaunchLesson,
  onOpenExperiment,
  onOpenIntentEvidence,
  onClose
}) => {
  const [query, setQuery] = useState('');
  const [vaultRecords, setVaultRecords] = useState<VaultRecord[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [activeLesson, setActiveLesson] = useState<LessonDocumentV1 | null>(null);
  const [history, setHistory] = useState(emptyLessonHistory);
  const [editorDirty, setEditorDirty] = useState(false);
  const busyRef = useRef(false);
  const [lessonBusy, setLessonBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const refreshRecords = async () => {
    const list = await sharedVaultStore.listAll();
    setVaultRecords(list);
    if (sharedVaultStore.rejectedRecordCount) setErrorMsg(`已隔离 ${sharedVaultStore.rejectedRecordCount} 条损坏记录，未覆盖原数据。`);
  };
  const refreshVault = async () => {
    await sharedVaultStore.mergeBuiltinAssets(builtinVaultAssets);
    await refreshRecords();
  };

  useEffect(() => {
    void refreshVault().catch(error => setErrorMsg(error instanceof Error ? error.message : String(error)));
  }, []);

  const searchEntries: GlobalSearchEntry[] = useMemo(() => {
    const list: GlobalSearchEntry[] = [];
    for (const p of simulationCatalog) {
      list.push({
        kind: 'model',
        id: `model:${p.meta.id}`,
        modelId: p.meta.id,
        title: p.meta.title,
        subtitle: `${p.meta.textbookRef} · ${p.meta.difficulty}`,
        keywords: [...p.meta.curriculumTags, p.meta.id]
      });
    }
    for (const rec of vaultRecords) {
      list.push({
        kind: 'vault',
        id: `vault:${rec.id}`,
        modelId: rec.modelId,
        record: rec,
        title: rec.title,
        subtitle: rec.kind==='intent-evidence' ? 'AI 历史验证证据 · 重新确认后复算' : rec.kind === 'experiment' ? `实验资产 · ${rec.payload.experiment?.evidenceKind==='csv-fit'?'CSV 拟合':rec.payload.experiment?.evidenceKind==='fft-spectrum'?'FFT 频谱':'参数扫描'} · 打开时复算` : rec.kind === 'lesson' ? `课件 · ${rec.payload.lesson?.segments.length ?? 0} 个实验` : `${rec.source === 'builtin' ? '仓库内置 JSON' : '个人 Vault 收藏'} · ${rec.modelId}`,
        keywords: [...rec.tags, rec.id, rec.payload.notes ?? '']
      });
    }
    return list;
  }, [vaultRecords]);

  const ranked = useMemo(() => searchGlobalEntries(searchEntries, query, 24), [searchEntries, query]);

  const handleSaveCurrent = async () => {
    const id = `user:${currentModelId}:${Date.now()}`;
    await sharedVaultStore.put({
      id,
      kind: 'scene',
      modelId: currentModelId,
      title: `${currentModelTitle} · 课堂快照`,
      tags: [currentModelId, '自定义场景'],
      updatedAt: new Date().toISOString(),
      source: 'user',
      payload: {
        params: { ...currentParams },
        notes: '从 Ctrl+K 面板快速保存的物理实验参数'
      }
    });
    await refreshVault();
    setStatusMsg('已收藏当前参数场景至 Vault');
  };

  const runLessonAction = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setLessonBusy(true); setErrorMsg(null); setStatusMsg(null);
    try { await action(); }
    catch (error) { setErrorMsg(error instanceof Error ? error.message : String(error)); }
    finally { busyRef.current = false; setLessonBusy(false); }
  };

  const captureScene = (): SceneDSL => ({
    schemaVersion: '2.0', modelId: currentModelId, title: currentModelTitle,
    params: { ...currentParams }, visibleLayers: [...currentLayers], activeFrameId: currentFrameId,
    ...(currentPresetId ? { presetId: currentPresetId } : {})
  });
  const captureSegment = () => ({ id: crypto.randomUUID(), label: currentModelTitle, scene: captureScene() });
  const openLesson = async (record: VaultRecord) => {
    await runLessonAction(async () => {
      const id = record.payload.lesson?.id;
      if (!id) throw new Error('课件记录损坏。');
      const lesson = await sharedVaultStore.readLesson(id);
      if (!lesson) throw new Error('找不到课件。');
      setActiveLesson(lesson); setHistory(emptyLessonHistory()); setEditorDirty(false);
    });
  };
  const persistLesson = async (draft: LessonDocumentV1, expectedRevision: number | null) => {
    const saved = await sharedVaultStore.saveLesson(draft, expectedRevision);
    const lesson = saved.record.payload.lesson!;
    setActiveLesson(lesson);
    await refreshRecords();
    setStatusMsg(saved.persistence === 'indexeddb' ? '课件已保存，可重新打开' : '课件仅保存于内存，关闭页面前请导出');
  };
  const handleNewLesson = () => runLessonAction(async () => {
    const title = currentModelTitle + ' · 课件';
    await persistLesson({ schemaVersion: '1.0', id: crypto.randomUUID(), title, revision: 1,
      objectives: [], segments: [captureSegment()] }, null);
    setHistory(emptyLessonHistory()); setEditorDirty(false);
  });
  const handleCreateDemo = (id: string) => runLessonAction(async () => {
    if (editorDirty) return;
    const lesson = await createDemoLesson(id, crypto.randomUUID());
    await persistLesson(lesson, null);
    setHistory(emptyLessonHistory()); setEditorDirty(false);
    setStatusMsg('已创建示范课独立副本，可直接修改或演说');
  });
  const handleEdit = (edit: LessonEdit) => runLessonAction(async () => {
    if (!activeLesson) return;
    const next = applyLessonEdit(activeLesson, edit);
    await persistLesson({ ...next, revision: activeLesson.revision + 1 }, activeLesson.revision);
    setHistory(recordLessonEdit(history, activeLesson));
    setEditorDirty(false);
  });
  const handleHistory = (direction: 'undo' | 'redo') => runLessonAction(async () => {
    if (!activeLesson) return;
    const next = lessonHistoryStep(history, activeLesson, direction);
    if (!next) return;
    await persistLesson(next.document, activeLesson.revision);
    setHistory(next.history); setEditorDirty(false);
  });
  const handleLaunch = (previewSegmentId?: string) => runLessonAction(async () => {
    if (!activeLesson || editorDirty) return;
    if (await onLaunchLesson(structuredClone(activeLesson), previewSegmentId)) onClose();
    else throw new Error('课件演说未启动，请检查模型加载状态。');
  });
  const requestClose = () => {
    if (busyRef.current) return;
    if (editorDirty) { setErrorMsg('请先保存或放弃未保存的课件文字。'); return; }
    onClose();
  };

  const handleShareLesson = (visibility: LessonVisibility) => runLessonAction(async () => {
    if (!activeLesson || editorDirty) return;
    const json = encodeLessonExchange(activeLesson, visibility);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json;charset=utf-8' }));
    try {
      const a = document.createElement('a');
      a.href = url;
      a.download = 'physforge-lesson-' + visibility + '.json';
      a.click();
      setStatusMsg(visibility === 'student' ? '已导出学生版（不含私密提词及场景备注）' : '已导出教师版（含明文私密内容）');
    } finally { window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
  });
  const handleImportLesson = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || editorDirty) return;
    await runLessonAction(async () => {
      if (file.size > LESSON_EXCHANGE_MAX_BYTES) throw new Error('课件文件超过大小限制。');
      const exchange = decodeLessonExchange(await file.text());
      const copy = copyImportedLesson(exchange, crypto.randomUUID());
      await persistLesson(copy, null);
      setHistory(emptyLessonHistory()); setEditorDirty(false);
      setStatusMsg(exchange.visibility === 'teacher' ? '已导入独立教师课件副本（含私密讲稿）' : '已导入独立学生课件副本');
    });
  };
  const handleExportZip = () => runLessonAction(async () => {
    const bytes = await sharedVaultStore.exportZipBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    const blob = new Blob([copy], { type: 'application/zip' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'physforge-vault-backup.zip';
    a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    setStatusMsg(`已打包导出 ${(bytes.byteLength / 1024).toFixed(1)} KB ZIP 资产包`);
  });

  const handleImportZip = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    await runLessonAction(async () => {
      if(file.size>VAULT_ZIP_MAX_BYTES)throw new Error('ZIP 超过压缩文件大小限制。');
      const buf = new Uint8Array(await file.arrayBuffer());
      const imported = await sharedVaultStore.importZipBytes(buf);
      await refreshVault();
      setStatusMsg(`已从 ZIP 恢复 ${imported.length} 条 Vault 记录`);
    });
  };

  const handleSyncDirectory = () => runLessonAction(async () => {
    const picker = (window as unknown as { showDirectoryPicker?: () => Promise<DirectoryHandleLike> })
      .showDirectoryPicker;
    if (!picker) {
      setStatusMsg('当前浏览器上下文不支持 File System Access API，已使用 IndexedDB 与 ZIP 导出。');
      return;
    }
    const dir = await picker();
    const count = await sharedVaultStore.syncToDirectoryHandle(dir);
    setStatusMsg(`已同步 ${count} 条记录至本地文件夹 "${dir.name}"`);
  });

  return (
    <div
      data-testid="command-palette-modal"
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-950/70 backdrop-blur-xs p-4"
      onClick={requestClose}
    >
      <div
        className="w-full max-w-2xl rounded-2xl border shadow-2xl overflow-y-auto flex flex-col max-h-[calc(100dvh-2rem)]"
        style={{
          borderColor: 'var(--pf-border)',
          backgroundColor: 'var(--pf-surface)',
          color: 'var(--pf-text)'
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex shrink-0 items-center gap-2 px-4 py-3 border-b" style={{ borderColor: 'var(--pf-border)' }}>
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            type="text"
            autoFocus
            data-testid="command-palette-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索模型、人教版章节、课标标签、磁聚焦预设或本地 Vault..."
            className="flex-1 bg-transparent outline-none text-sm"
          />
          <button type="button" onClick={requestClose} className="p-1 rounded cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Vault 工具栏 */}
        <div
          className="flex shrink-0 flex-wrap items-center gap-2 px-4 py-2 border-b text-xs"
          style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}
        >
          <button
            type="button"
            data-testid="btn-vault-save"
            disabled={lessonBusy || editorDirty}
            onClick={handleSaveCurrent}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-sky-500 text-slate-950 font-bold cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>收藏当前场景</span>
          </button>
          <button type="button" data-testid="btn-lesson-new" disabled={lessonBusy || editorDirty} onClick={handleNewLesson}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer disabled:opacity-50"
            style={{ borderColor: 'var(--pf-border)' }}>新建课件</button>
          <button
            type="button"
            data-testid="btn-vault-export-zip"
            disabled={lessonBusy || editorDirty}
            title="教师完整备份（含课件私密提词、实验原始数据及 AI 验证条件，不应直接公开分享）"
            onClick={handleExportZip}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <Archive className="w-3.5 h-3.5" />
            <span>教师完整 ZIP 备份</span>
          </button>
          <label className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer" style={{ borderColor: 'var(--pf-border)' }}>
            <Upload className="w-3.5 h-3.5"/><span>导入课件 JSON</span>
            <input data-testid="lesson-import-json" type="file" accept=".json,application/json" disabled={lessonBusy || editorDirty} className="hidden" onChange={handleImportLesson}/>
          </label>
          <label
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <Upload className="w-3.5 h-3.5" />
            <span>导入 ZIP</span>
            <input type="file" accept=".zip" disabled={lessonBusy || editorDirty} className="hidden" onChange={handleImportZip} />
          </label>
          <button
            type="button"
            disabled={lessonBusy || editorDirty}
            onClick={handleSyncDirectory}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <FolderSync className="w-3.5 h-3.5" />
            <span>目录同步</span>
          </button>
          {statusMsg && <span data-testid="vault-status" className="text-emerald-300 font-semibold ml-auto">{statusMsg}</span>}
          {errorMsg && <span role="alert" data-testid="vault-error" className="text-rose-400 font-semibold break-words max-w-full">{errorMsg}</span>}
        </div>

        <details className="px-4 py-2 border-b text-xs shrink-0" style={{ borderColor: 'var(--pf-border)' }}>
          <summary className="cursor-pointer">三套示范课（创建独立可编辑副本）</summary>
          <div className="mt-2 flex flex-wrap gap-2">{lessonDemoCatalog.map(d=><button type="button" key={d.id} data-testid={'demo-lesson-' + d.id}
            className="border rounded px-2 py-1 hover:bg-sky-500/10 disabled:opacity-40" disabled={lessonBusy || editorDirty}
            onClick={()=>void handleCreateDemo(d.id)}>{d.title}</button>)}</div>
        </details>
        {activeLesson && <LessonEditorPanel key={activeLesson.id} lesson={activeLesson} currentScene={captureScene()} onCaptureCamera={onCaptureStoryCamera}
          busy={lessonBusy} canUndo={history.past.length > 0} canRedo={history.future.length > 0}
          onEdit={handleEdit} onUndo={() => void handleHistory('undo')} onRedo={() => void handleHistory('redo')}
          onPreview={segmentId => void handleLaunch(segmentId)} onPresent={() => void handleLaunch()} onShare={handleShareLesson}
          onClose={() => { setActiveLesson(null); setHistory(emptyLessonHistory()); setEditorDirty(false); }} onDirty={setEditorDirty} />}
        <div className="overflow-y-auto min-h-[72px] divide-y" style={{ borderColor: 'var(--pf-border)' }}>
          {ranked.map(({ entry }) => (
            <button
              key={entry.id}
              type="button"
              data-testid={`palette-item-${entry.id}`}
              disabled={lessonBusy || editorDirty}
              onClick={() => {
                if (entry.kind === 'vault' && entry.record.kind === 'lesson') { void openLesson(entry.record); return; }
                if(entry.kind==='vault'&&entry.record.kind==='intent-evidence'){
                  void runLessonAction(async()=>{
                    const id=entry.record.payload.intentEvidence?.id;
                    if(!id)throw Error('AI 证据记录损坏。');
                    const opened=await sharedVaultStore.openIntentEvidence(id);
                    if(!opened)throw Error('找不到 AI 证据记录。');
                    onOpenIntentEvidence(opened.document.evidenceJson);onClose();
                  });return;
                }
                if (entry.kind === 'vault' && entry.record.kind === 'experiment') {
                  const id=entry.record.payload.experiment?.id;
                  if(id){onOpenExperiment(id);onClose();}else setErrorMsg('实验记录损坏。');
                  return;
                }
                if (entry.kind === 'model') {
                  onSelectModelPreset(entry.modelId);
                } else if (entry.kind === 'preset') {
                  onSelectModelPreset(entry.modelId, entry.presetId);
                } else {
                  onSelectModelPreset(
                    entry.modelId,
                    undefined,
                    entry.record.payload.params ?? entry.record.payload.scene?.params
                  );
                }
                onClose();
              }}
              className="w-full text-left px-4 py-2.5 hover:bg-sky-500/10 transition flex items-center justify-between gap-3 cursor-pointer"
            >
              <div className="min-w-0">
                <div className="font-semibold text-sm truncate">{entry.title}</div>
                <div className="text-xs truncate" style={{ color: 'var(--pf-text-muted)' }}>
                  {entry.subtitle}
                </div>
              </div>
              <span className="shrink-0 text-[11px] uppercase px-2 py-0.5 rounded bg-slate-800 text-sky-300">
                {entry.kind}
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
