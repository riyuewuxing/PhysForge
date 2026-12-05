import React, { useState, useEffect } from 'react';
import { LESSON_LIMITS, type LessonDocumentV1 } from '@physforge/workspace-vault';
import type { StoryCameraCapture } from '../presentation/storyCamera.js';
import type { SceneDSL, StoryBeat } from '@physforge/sim-sdk';
import { canCaptureLessonBeat, type LessonEdit } from './lessonEditing.js';
import { BeatAdvancedFields } from './BeatAdvancedFields.js';

interface Props {
  lesson: LessonDocumentV1;
  currentScene: SceneDSL;
  onCaptureCamera: StoryCameraCapture;
  busy: boolean;
  canUndo: boolean;
  canRedo: boolean;
  onEdit: (edit: LessonEdit) => void;
  onUndo: () => void;
  onRedo: () => void;
  onPreview: (segmentId: string) => void;
  onPresent: () => void;
  onShare: (visibility: 'student' | 'teacher') => void;
  onClose: () => void;
  onDirty: (dirty: boolean) => void;
}
const button = 'pf-sec-btn px-2 py-1 text-xs';
const input = 'pf-sec-input min-w-0 w-full px-2 py-1 text-sm';
export const LessonEditorPanel: React.FC<Props> = ({ lesson, currentScene, onCaptureCamera, busy, canUndo, canRedo, onEdit, onUndo, onRedo, onPreview, onPresent, onShare, onClose, onDirty }) => {
  const [selected, setSelected] = useState(lesson.segments[0]!.id);
  const segment = lesson.segments.find(s => s.id === selected) ?? lesson.segments[0]!;
  const [selectedBeat, setSelectedBeat] = useState<string | null>(null);
  const beat = segment.deck?.beats.find(b => b.id === selectedBeat) ?? segment.deck?.beats[0];
  const [title, setTitle] = useState(lesson.title);
  const [objectives, setObjectives] = useState(lesson.objectives.join('\n'));
  const [curriculum, setCurriculum] = useState(lesson.curriculumRef ?? '');
  const [label, setLabel] = useState(segment.label);
  const [beatTitle, setBeatTitle] = useState(beat?.title ?? '');
  const [caption, setCaption] = useState(beat?.caption ?? '');
  const [notes, setNotes] = useState(beat?.speakerNotes ?? '');
  const [action, setAction] = useState<NonNullable<StoryBeat['simAction']>>(beat?.simAction ?? 'keep');

  useEffect(() => { setTitle(lesson.title); setObjectives(lesson.objectives.join('\n')); setCurriculum(lesson.curriculumRef ?? ''); }, [lesson]);
  useEffect(() => { setLabel(segment.label); }, [segment]);
  useEffect(() => { setBeatTitle(beat?.title ?? ''); setCaption(beat?.caption ?? ''); setNotes(beat?.speakerNotes ?? ''); setAction(beat?.simAction ?? 'keep'); }, [beat]);
  const metaDirty = title !== lesson.title || objectives !== lesson.objectives.join('\n') || curriculum !== (lesson.curriculumRef ?? '');
  const labelDirty = label !== segment.label;
  const beatDirty = Boolean(beat && (beatTitle !== beat.title || caption !== beat.caption || notes !== beat.speakerNotes || action !== (beat.simAction ?? 'keep')));
  const [advancedDirty, setAdvancedDirty] = useState(false);
  const [teacherExport, setTeacherExport] = useState(false);
  const [captureError, setCaptureError] = useState('');
  const dirty = metaDirty || labelDirty || beatDirty || advancedDirty;
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  const locked = busy || dirty;
  const segIndex = lesson.segments.findIndex(s => s.id === segment.id);
  const beatIndex = segment.deck?.beats.findIndex(b => b.id === beat?.id) ?? -1;
  const discard = () => {
    setTitle(lesson.title); setObjectives(lesson.objectives.join('\n')); setCurriculum(lesson.curriculumRef ?? '');
    setLabel(segment.label); setBeatTitle(beat?.title ?? ''); setCaption(beat?.caption ?? ''); setNotes(beat?.speakerNotes ?? ''); setAction(beat?.simAction ?? 'keep');
  };
  return <section data-testid="lesson-draft-panel" className="px-4 py-3 border-b block space-y-2 overflow-y-auto max-h-[55vh] shrink-0 pf-sec-divider" style={{ background: 'rgba(30, 29, 35, 0.36)' }}>
    <div className="flex items-center gap-2">
      <input aria-label="课件标题" data-testid="lesson-title" value={title} disabled={busy || labelDirty || beatDirty || advancedDirty} onChange={e => setTitle(e.target.value)} className={input}/>
      <span className="pf-sec-mono text-xs whitespace-nowrap" style={{ color: 'var(--pf-ref-text-muted)' }}>版本 {lesson.revision}</span>
      <button type="button" disabled={locked} onClick={onClose} className={button + ' shrink-0 whitespace-nowrap'}>收起</button>
    </div>
    <details className="text-xs"><summary className="cursor-pointer">教学目标与教材关联</summary>
      <label className="block mt-1">教材关联<input aria-label="教材关联" className={input} value={curriculum} disabled={busy || labelDirty || beatDirty || advancedDirty} onChange={e => setCurriculum(e.target.value)}/></label>
      <label className="block mt-1">教学目标（每行一条）<textarea aria-label="教学目标" rows={2} className={input} value={objectives} disabled={busy || labelDirty || beatDirty || advancedDirty} onChange={e => setObjectives(e.target.value)}/></label>
    </details>
    <div className="flex gap-1.5 flex-wrap">
      <button type="button" data-testid="btn-lesson-rename" disabled={busy || advancedDirty || !metaDirty || !title.trim()} className={button} onClick={() => onEdit({ kind: 'metadata', title, objectives: objectives.split('\n').map(x => x.trim()).filter(Boolean), curriculumRef: curriculum })}>保存课件信息</button>
      <button type="button" data-testid="btn-lesson-append" disabled={locked || lesson.segments.length >= LESSON_LIMITS.segments} className={button} onClick={() => onEdit({ kind: 'append', segment: { id: crypto.randomUUID(), label: currentScene.title ?? currentScene.modelId, scene: currentScene } })}>加入当前实验</button>
      <button type="button" data-testid="btn-lesson-undo" disabled={locked || !canUndo} className={button} onClick={onUndo}>撤销</button>
      <button type="button" data-testid="btn-lesson-redo" disabled={locked || !canRedo} className={button} onClick={onRedo}>重做</button>
      <button type="button" data-testid="btn-lesson-present" disabled={locked} className="pf-sec-btn-primary px-2.5 py-1 text-xs" onClick={onPresent}>整课演说</button>
      {(metaDirty || labelDirty || beatDirty) && <button type="button" disabled={busy} className={button} onClick={discard}>放弃未保存文字</button>}
      {dirty && <span className="text-xs self-center font-medium" style={{ color: 'var(--pf-ref-amber)' }}>尚有未保存修改</span>}
    </div>
    <details className="pf-sec-recessed p-2 text-xs"><summary className="cursor-pointer">课件分享与备份</summary>
      <p className="mt-1" style={{ color: 'var(--pf-ref-text-muted)' }}>学生版不含私密提词、场景备注；标题、字幕、参数等公开字段仍会分享，请自行检查。</p>
      <div className="flex flex-wrap gap-2 mt-2 items-center">
        <button type="button" data-testid="btn-lesson-share-student" className="pf-sec-btn-cyan px-2.5 py-1 text-xs" disabled={locked} onClick={()=>onShare('student')}>导出学生版 JSON</button>
        <label className="flex gap-1 items-center"><input type="checkbox" aria-label="确认导出私密教师版" checked={teacherExport} disabled={locked} onChange={e=>setTeacherExport(e.target.checked)}/>我确认教师版含明文私密讲稿</label>
        <button type="button" data-testid="btn-lesson-share-teacher" className={button} disabled={locked || !teacherExport} onClick={()=>{setTeacherExport(false);onShare('teacher');}}>导出教师版 JSON</button>
      </div>
    </details>
    <ol className="max-h-28 overflow-y-auto text-xs space-y-1">
      {lesson.segments.map((s, index) => <li key={s.id} data-testid="lesson-segment">
        <button type="button" data-testid={'lesson-select-' + index} className={'block w-full text-left rounded-[8px] px-2 py-1 border ' + (s.id === segment.id ? 'pf-sec-badge-cyan' : 'border-transparent')} disabled={locked} onClick={() => { setSelected(s.id); setSelectedBeat(null); }}>
          {index + 1}. {s.label} <span style={{ color: 'var(--pf-ref-text-muted)' }}>· {s.scene.modelId} · {s.deck?.beats.length ?? 0} 镜</span>
        </button>
      </li>)}
    </ol>
    {segment.scene.notes&&<details data-testid="lesson-private-scene-notes" className="pf-sec-recessed p-2 text-xs"><summary className="cursor-pointer">教师场景备注（学生版不含）</summary><pre className="whitespace-pre-wrap break-all">{segment.scene.notes}</pre></details>}
    <div className="pf-sec-card p-2.5 flex flex-col gap-2">
      <div className="flex gap-1 flex-wrap">
        <button type="button" data-testid="btn-segment-up" disabled={locked || segIndex === 0} className={button} onClick={() => onEdit({ kind: 'move-segment', segmentId: segment.id, delta: -1 })}>上移</button>
        <button type="button" data-testid="btn-segment-down" disabled={locked || segIndex === lesson.segments.length - 1} className={button} onClick={() => onEdit({ kind: 'move-segment', segmentId: segment.id, delta: 1 })}>下移</button>
        <button type="button" data-testid="btn-segment-copy" disabled={locked || lesson.segments.length >= LESSON_LIMITS.segments} className={button} onClick={() => onEdit({ kind: 'copy-segment', segmentId: segment.id, newId: crypto.randomUUID() })}>复制实验</button>
        <button type="button" data-testid="btn-segment-delete" disabled={locked || lesson.segments.length <= 1} className={button} onClick={() => onEdit({ kind: 'remove-segment', segmentId: segment.id })}>删除实验</button>
        <button type="button" data-testid="btn-segment-preview" disabled={locked} className={button} onClick={() => onPreview(segment.id)}>预览本实验</button>
      </div>
      <div className="flex gap-1">
        <input aria-label="实验标题" data-testid="lesson-segment-label" value={label} disabled={busy || metaDirty || beatDirty || advancedDirty} onChange={e => setLabel(e.target.value)} className={input}/>
        <button type="button" disabled={busy || advancedDirty || !labelDirty || !label.trim()} className={button + ' whitespace-nowrap'} onClick={() => onEdit({ kind: 'label', segmentId: segment.id, label })}>保存标题</button>
      </div>
      <div className="flex items-center gap-2 flex-wrap text-xs">
        <button type="button" data-testid="btn-beat-capture" disabled={locked || !canCaptureLessonBeat(segment, currentScene)} className={button} onClick={() => onEdit({ kind: 'capture-beat', segmentId: segment.id, beatId: crypto.randomUUID(), scene: currentScene })}>捕获当前分镜</button>
        <button type="button" data-testid="btn-beat-capture-camera" disabled={locked || !canCaptureLessonBeat(segment, currentScene)} className={button} onClick={() => {
          const camera = onCaptureCamera(currentScene.modelId, currentScene.activeFrameId ?? 'ground');
          if (!camera) { setCaptureError('当前镜头尚未绘制、正在切换或不支持捕获。请返回工作台稳定视角后重试。'); return; }
          setCaptureError('');
          onEdit({ kind: 'capture-beat', segmentId: segment.id, beatId: crypto.randomUUID(), scene: currentScene, camera });
        }}>连同当前镜头捕获</button>
        <span style={{ color: 'var(--pf-ref-text-muted)' }}>{segment.scene.modelId === currentScene.modelId ? '保存当前参数、图层及参考系；镜头捕获不保存运行中的物理状态' : '切换到本实验模型后可捕获'}</span>
        {captureError && <span role="alert" style={{ color: 'var(--pf-ref-coral)' }}>{captureError}</span>}
      </div>
      {segment.deck && beat && <>
        <div className="flex flex-wrap gap-1">{segment.deck.beats.map((b, i) => <button key={b.id} type="button" data-testid={'lesson-beat-' + i} disabled={locked} onClick={() => setSelectedBeat(b.id)} className={b.id === beat.id ? 'pf-sec-tab pf-sec-tab-active text-xs py-1 px-2' : button}>{i + 1}. {b.title}</button>)}</div>
        <div className="flex flex-wrap gap-1">
          <button type="button" data-testid="btn-beat-up" disabled={locked || beatIndex <= 0} className={button} onClick={() => onEdit({ kind: 'move-beat', segmentId: segment.id, beatId: beat.id, delta: -1 })}>分镜上移</button>
          <button type="button" data-testid="btn-beat-down" disabled={locked || beatIndex >= segment.deck!.beats.length - 1} className={button} onClick={() => onEdit({ kind: 'move-beat', segmentId: segment.id, beatId: beat.id, delta: 1 })}>分镜下移</button>
          <button type="button" data-testid="btn-beat-copy" disabled={locked || segment.deck.beats.length >= LESSON_LIMITS.beatsPerSegment} className={button} onClick={() => onEdit({ kind: 'copy-beat', segmentId: segment.id, beatId: beat.id, newId: crypto.randomUUID() })}>复制分镜</button>
          <button type="button" data-testid="btn-beat-delete" disabled={locked} className={button} onClick={() => onEdit({ kind: 'remove-beat', segmentId: segment.id, beatId: beat.id })}>删除分镜</button>
        </div>
        <label className="text-xs">分镜标题<input aria-label="分镜标题" className={input} value={beatTitle} disabled={busy || metaDirty || labelDirty || advancedDirty} onChange={e => setBeatTitle(e.target.value)}/></label>
        <label className="text-xs">公开字幕<textarea aria-label="公开字幕" rows={2} className={input} value={caption} disabled={busy || metaDirty || labelDirty || advancedDirty} onChange={e => setCaption(e.target.value)}/></label>
        <label className="text-xs">教师私密提词<textarea aria-label="教师私密提词" rows={2} className={input} value={notes} disabled={busy || metaDirty || labelDirty || advancedDirty} onChange={e => setNotes(e.target.value)}/></label>
        <div className="flex gap-2 items-center flex-wrap text-xs">
          <label>播放动作 <select aria-label="播放动作" value={action} className="pf-sec-select p-1" disabled={busy || metaDirty || labelDirty || advancedDirty} onChange={e => setAction(e.target.value as NonNullable<StoryBeat['simAction']>)}>
            <option value="reset-pause">复位暂停</option><option value="reset-play">复位播放</option><option value="keep">保持</option><option value="play">播放</option><option value="pause">暂停</option>
          </select></label>
          <button type="button" data-testid="btn-beat-save" disabled={busy || advancedDirty || !beatDirty || !beatTitle.trim()} className={button} onClick={() => onEdit({ kind: 'edit-beat', segmentId: segment.id, beatId: beat.id, title: beatTitle, caption, speakerNotes: notes, simAction: action })}>保存分镜</button>
        </div>
        <BeatAdvancedFields key={segment.id + ':' + beat.id} segment={segment} beat={beat} busy={busy}
          otherDirty={metaDirty || labelDirty || beatDirty} onDirty={setAdvancedDirty}
          onSave={settings => onEdit({ kind: 'advanced-beat', segmentId: segment.id, beatId: beat.id, settings })}/>
      </>}
    </div>
  </section>;
};
