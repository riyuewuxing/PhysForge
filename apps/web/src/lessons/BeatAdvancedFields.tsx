import React, { useEffect, useState } from 'react';
import type { LessonSegment } from '@physforge/workspace-vault';
import type { StoryBeat } from '@physforge/sim-sdk';
import { draftBeatSettings, getBeatCapabilities, parseBeatSettings, type BeatCapabilities, type BeatSettings, type BeatSettingsDraft } from './lessonBeatSettings.js';

interface Props {
  segment: LessonSegment;
  beat: StoryBeat;
  busy: boolean;
  otherDirty: boolean;
  onDirty: (dirty: boolean) => void;
  onSave: (settings: BeatSettings) => void;
}
const field = 'bg-transparent border rounded px-2 py-1 min-w-0 w-full text-sm';
const button = 'border rounded px-2 py-1 text-xs hover:bg-sky-500/10 disabled:opacity-40';
const select = 'bg-slate-800 text-slate-100 rounded p-1 w-full';
export const BeatAdvancedFields: React.FC<Props> = ({ segment, beat, busy, otherDirty, onDirty, onSave }) => {
  const [expanded, setExpanded] = useState(false);
  const [draft, setDraft] = useState(() => draftBeatSettings(beat));
  const [capabilities, setCapabilities] = useState<BeatCapabilities | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => { setDraft(draftBeatSettings(beat)); setError(''); }, [beat]);
  useEffect(() => {
    if (!expanded) return;
    let current = true;
    setCapabilities(null); setLoading(true);
    void getBeatCapabilities(segment, beat.id).then(value => {
      if (current) setCapabilities(value);
    }).catch(err => { if (current) setError(err instanceof Error ? err.message : String(err)); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [segment, beat.id, expanded]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(draftBeatSettings(beat));
  useEffect(() => { onDirty(dirty); return () => onDirty(false); }, [dirty, onDirty]);
  const disabled = busy || otherDirty || loading || !capabilities;
  function change<K extends keyof BeatSettingsDraft>(key: K, value: BeatSettingsDraft[K]) {
    setDraft(previous => ({ ...previous, [key]: value })); setError('');
  }
  const number = (key: keyof BeatSettingsDraft, label: string, step = 'any') =>
    <label className="block text-xs">{label}<input aria-label={label} type="number" step={step} className={field} disabled={disabled} value={String(draft[key])} onChange={e => change(key, e.target.value)}/></label>;
  const save = () => {
    if (!capabilities) return;
    try { onSave(parseBeatSettings(draft, capabilities)); }
    catch (err) { setError(err instanceof Error ? err.message : String(err)); }
  };
  return <details data-testid="beat-advanced" className="border rounded-lg p-2 text-xs" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary className="cursor-pointer">高级分镜 · 镜头 / 定格 / 公式</summary>
    {expanded && <div className="space-y-3 mt-2">
      {loading && <p>正在读取真实模型能力…</p>}
      {capabilities && <>
        <div className="grid grid-cols-2 gap-2">
          {number('tweenMs','参数过渡 ms','1')}
          {number('cameraMs','镜头过渡 ms','1')}
        </div>
        <label className="flex gap-2 items-center"><input type="checkbox" aria-label="启用二维镜头" checked={draft.camera2d} disabled={disabled} onChange={e => change('camera2d', e.target.checked)}/>二维镜头</label>
        {draft.camera2d && <div className="grid grid-cols-[repeat(auto-fit,minmax(110px,1fr))] gap-2">{number('centerX','中心 X')}{number('centerY','中心 Y')}{number('zoom','缩放倍率')}</div>}
        <label className="flex gap-2 items-center"><input type="checkbox" aria-label="启用三维镜头" checked={draft.camera3d} disabled={disabled || (!capabilities.hasSpatialCamera && !draft.camera3d)} onChange={e => change('camera3d', e.target.checked)}/>三维镜头 {capabilities.hasSpatialCamera ? '（弧度）' : '（本模型不支持）'}</label>
        {draft.camera2d && draft.camera3d && <p className="opacity-70">同时设置时优先使用三维关键帧；压平时按模型剖面坐标换算。</p>}
        {draft.camera3d && <div className="grid grid-cols-2 gap-2">{number('azimuth','方位角 rad')}{number('polar','极角 rad')}{number('targetX','目标 X')}{number('targetY','目标 Y')}{number('targetZ','目标 Z')}{number('height','可见高度')}{number('morph','压平进度 0–1')}</div>}
        <label className="flex gap-2 items-center"><input aria-label="显示受力图" type="checkbox" checked={draft.fbd} disabled={disabled || (!capabilities.hasFbd && !draft.fbd)} onChange={e=>change('fbd', e.target.checked)}/>显示受力图</label>
        <label className="block">高亮公式<select aria-label="高亮公式" className={select} value={draft.formula} disabled={disabled} onChange={e=>change('formula', e.target.value)}>
          <option value="">不高亮</option>{capabilities.formulas.map(f=><option key={f.id} value={f.id}>{f.label}</option>)}
        </select></label>
        <label className="flex gap-2 items-center"><input aria-label="启用自动定格" type="checkbox" checked={draft.freeze} disabled={disabled || (!capabilities.canFreeze && !draft.freeze)} onChange={e=>change('freeze', e.target.checked)}/>自动定格 {capabilities.canFreeze ? '' : '（静态实验不可用）'}</label>
        {draft.freeze && <div className="space-y-2">
          <label className="block">观测量<select aria-label="定格观测量" className={select} value={draft.observable} disabled={disabled} onChange={e=>change('observable', e.target.value)}>
            <option value="">请选择</option>{capabilities.observations.map(o=><option key={o.key} value={o.key}>{o.label} {o.unit}（初值 {o.initial.toPrecision(4)}）</option>)}
          </select></label>
          <label className="block">条件<select aria-label="定格条件" className={select} value={draft.operator} disabled={disabled} onChange={e=>change('operator', e.target.value as BeatSettingsDraft['operator'])}>
            <option value=">=">达到或超过 ≥</option><option value="<=">达到或低于 ≤</option><option value="cross">穿越阈值</option>
          </select></label>
          {number('threshold','定格阈值')}
          <label className="block">提示<input aria-label="定格提示" className={field} value={draft.badge} disabled={disabled} onChange={e=>change('badge', e.target.value)}/></label>
          <p className="opacity-70">按真实仿真步进检测观测量；阈值是否可达需实际播放确认。不是精确碰撞事件求解器。</p>
        </div>}
        <div className="flex gap-2">
          <button type="button" data-testid="btn-beat-advanced-save" className={button} disabled={disabled || !dirty} onClick={save}>保存高级设置</button>
          <button type="button" className={button} disabled={busy || !dirty} onClick={()=>{setDraft(draftBeatSettings(beat));setError('');}}>放弃修改</button>
        </div>
      </>}
      {error && <p role="alert" data-testid="advanced-error" className="text-rose-400">{error}</p>}
    </div>}
  </details>;
};
