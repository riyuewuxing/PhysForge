import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, FileSpreadsheet, Play, SlidersHorizontal, X } from 'lucide-react';
import {
  PhaseXYPlotter,
  computeFftSpectrum,
  buildCsvExperiment,
  replayCsvExperiment,
  EXPERIMENT_JSON_MAX_BYTES,
  csvSourceLabel,
  SYNTHETIC_DAMPED_CSV,
  CSV_LIMITS,
  requireUniformSampleInterval,
  parsePhysicsCsv,
  type CsvSource,
  type PhaseXYPoint
} from '@physforge/analysis-lab';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import type { ParamRecord } from '@physforge/sim-sdk';
import { SweepTaskController, type SweepTaskState } from '../workers/sweepTask.js';
import { createExperimentDocument, EXPERIMENT_EVIDENCE_MAX_BYTES, type ExperimentDocumentV1, type VaultRecord } from '@physforge/workspace-vault';
import { sharedVaultStore } from '../lessons/workspaceVault.js';

export interface RecordedTelemetryFrame {
  readonly t: number;
  readonly observables: Readonly<Record<string, number>>;
}

interface AnalysisLabDrawerProps {
  readonly plugin: AnySimulationPlugin;
  readonly params: ParamRecord;
  readonly frames: readonly RecordedTelemetryFrame[];
  readonly theme: 'chalkboard' | 'projector';
  readonly onScrubTime: (t: number | null) => void;
  readonly initialExperimentId?:string|null;
  readonly onClose: () => void;
}

type LabTab = 'phase' | 'csv' | 'fft' | 'sweep' | 'saved';
type FitKind = 'linear' | 'polynomial' | 'exponential' | 'damped-harmonic';

function downloadExperiment(record: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(record,null,2)], {type:'application/json'}));
  const a = document.createElement('a');
  a.href=url; a.download=filename; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

export const AnalysisLabDrawer: React.FC<AnalysisLabDrawerProps> = ({
  plugin,
  params,
  frames,
  theme,
  onScrubTime,
  initialExperimentId,
  onClose
}) => {
  const [tab, setTab] = useState<LabTab>(initialExperimentId?'saved':'phase');
  const channels = plugin.getTelemetryChannels?.(params) ?? plugin.telemetryChannels;
  const [phaseXKey, setPhaseXKey] = useState<string>(channels[0]?.key ?? 't');
  const [phaseYKey, setPhaseYKey] = useState<string>(channels[1]?.key ?? channels[0]?.key ?? 't');
  const [showLoopArea, setShowLoopArea] = useState(false);

  // CSV & Curve Fitting state
  const [csvInput, setCsvInput] = useState<{text:string;source:CsvSource}>({
    text:SYNTHETIC_DAMPED_CSV, source:{kind:'synthetic',generator:'damped-oscillator-v1'}
  });
  const csvText = csvInput.text;
  const [csvImportError,setCsvImportError]=useState<string|null>(null);
  const [csvReplayNotice,setCsvReplayNotice]=useState(false);
  const csvReadSequence=useRef(0);
  useEffect(()=>()=>{csvReadSequence.current++;},[]);
  const editCsv=(text:string)=>{
    csvReadSequence.current++;
    setCsvImportError(null);setCsvReplayNotice(false);
    setCsvInput(previous=>({text,source:{kind:'manual',editedFrom:previous.source.kind==='manual'?previous.source.editedFrom:previous.source.kind}}));
  };
  const loadDemo=()=>{
    csvReadSequence.current++;
    setCsvImportError(null);setCsvReplayNotice(false);
    setCsvInput({text:SYNTHETIC_DAMPED_CSV,source:{kind:'synthetic',generator:'damped-oscillator-v1'}});
  };
  const importCsv=async(file:File)=>{
    const request=++csvReadSequence.current;
    setCsvImportError(null);setCsvReplayNotice(false);
    try{
      if(file.size>CSV_LIMITS.characters*4)throw new Error('文件超过大小限制。');
      const text=await file.text();
      if(text.length>CSV_LIMITS.characters)throw new Error('文件超过字符数限制。');
      if(request===csvReadSequence.current)setCsvInput({text,source:{kind:'imported',filename:file.name}});
    }catch(error){if(request===csvReadSequence.current)setCsvImportError(error instanceof Error?error.message:String(error));}
  };
  const [csvXCol, setCsvXCol] = useState<string>('');
  const [csvYCol, setCsvYCol] = useState<string>('');
  const [fitKind, setFitKind] = useState<FitKind>('damped-harmonic');
  const importEvidence=async(file:File)=>{
    const request=++csvReadSequence.current;
    setCsvImportError(null);setCsvReplayNotice(false);
    try{
      if(file.size>EXPERIMENT_JSON_MAX_BYTES)throw new Error('证据文件超过大小限制。');
      const text=await file.text();
      if(request!==csvReadSequence.current)return;
      const record=replayCsvExperiment(JSON.parse(text));
      if(request!==csvReadSequence.current)return;
      setCsvInput({text:record.rawCsv,source:record.source});
      setCsvXCol(record.selection.x.header);setCsvYCol(record.selection.y.header);setFitKind(record.fit.kind);
      setCsvReplayNotice(true);
    }catch(error){if(request===csvReadSequence.current)setCsvImportError(error instanceof Error?error.message:String(error));}
  };

  // FFT state
  const [fftChannel, setFftChannel] = useState<string>(channels[0]?.key ?? '');
  const [fftWindow, setFftWindow] = useState<'hann' | 'rectangular'>('hann');

  // Parameter sweep state
  const numericParams = useMemo(
    () => (plugin.getParamFields?.(params) ?? plugin.paramSchema).filter((f) => f.kind === 'number'),
    [plugin, params]
  );
  const [sweepParamKey, setSweepParamKey] = useState<string>(numericParams[0]?.key ?? '');
  const [sweepSteps, setSweepSteps] = useState<number>(8);
  const [sweepSimSteps, setSweepSimSteps] = useState<number>(180);
  const [sweepState, setSweepState] = useState<SweepTaskState>({status:'idle'});
  const [sweepReplayDoc,setSweepReplayDoc]=useState<Pick<ExperimentDocumentV1,'title'>|null>(null);
  const sweepTask = useMemo(()=>new SweepTaskController(
    ()=>new Worker(new URL('../workers/sweep.worker.ts',import.meta.url),{type:'module'}),setSweepState),[]);
  useEffect(()=>()=>sweepTask.dispose(),[sweepTask]);
  // An open drawer must not publish a previous model's result into a new context.
  const sweepContext=JSON.stringify([plugin.meta.id,params]);
  useEffect(()=>{sweepTask.reset();setSweepReplayDoc(null);},[sweepTask,sweepContext]);
  const sweepBusy=sweepState.status==='running';
  const sweepResult=sweepState.status==='success'?sweepState.result:null;
  const sweepError=sweepState.status==='error'?sweepState.error:null;
  const sweepField=numericParams.find(f=>f.key===sweepParamKey);
  const validSweep=Boolean(sweepField&&sweepField.max>sweepField.min&&Number.isInteger(sweepSteps)&&sweepSteps>=3&&sweepSteps<=25&&Number.isInteger(sweepSimSteps)&&sweepSimSteps>=30&&sweepSimSteps<=1200);

  const phasePoints: PhaseXYPoint[] = useMemo(
    () =>
      frames.flatMap((f) => {
        const x=phaseXKey==='t'?f.t:f.observables[phaseXKey];
        const y=phaseYKey==='t'?f.t:f.observables[phaseYKey];
        return typeof x==='number'&&typeof y==='number'&&Number.isFinite(x)&&Number.isFinite(y)?[{t:f.t,x,y}]:[];
      }),
    [frames, phaseXKey, phaseYKey]
  );

  const parsedCsv = useMemo(() => {
    try {
      return { ok: true as const, data: parsePhysicsCsv(csvText) };
    } catch (err) {
      return { ok: false as const, error: err instanceof Error ? err.message : String(err) };
    }
  }, [csvText]);

  const effectiveCsvX =
    parsedCsv.ok && parsedCsv.data.headers.includes(csvXCol)
      ? csvXCol
      : parsedCsv.ok
        ? (parsedCsv.data.headers[0] ?? '')
        : '';
  const effectiveCsvY =
    parsedCsv.ok && parsedCsv.data.headers.includes(csvYCol)
      ? csvYCol
      : parsedCsv.ok
        ? (parsedCsv.data.headers[1] ?? parsedCsv.data.headers[0] ?? '')
        : '';

  const csvFit = useMemo(()=>{
    if(!parsedCsv.ok)return {ok:false as const,error:parsedCsv.error};
    try{
      const fit=buildCsvExperiment(csvText,csvInput.source,{x:effectiveCsvX,y:effectiveCsvY},fitKind);
      return {ok:true as const,...fit};
    }catch(error){return {ok:false as const,error:error instanceof Error?error.message:String(error)};}
  },[parsedCsv,csvText,csvInput.source,effectiveCsvX,effectiveCsvY,fitKind]);

  const fft = useMemo(()=>{
    if(frames.length<8||!fftChannel)return {ok:false as const,error:'请先运行仿真，累计至少 8 帧有效采样。'};
    const samples=frames.map(f=>f.observables[fftChannel]);
    if(!samples.every((v):v is number=>typeof v==='number'&&Number.isFinite(v)))return {ok:false as const,error:'所选通道存在缺值，不以零补齐。'};
    try {
      const dt=requireUniformSampleInterval(frames.map(f=>f.t));
      return {ok:true as const,spectrum:computeFftSpectrum(samples,dt,{window:fftWindow,removeDc:true,topPeaks:3}),dt};
    }catch(error){return {ok:false as const,error:error instanceof Error?error.message:String(error)};}
  },[frames,fftChannel,fftWindow]);
  const fftSpectrum=fft.ok?fft.spectrum:null;

  const handleRunSweep=()=>{
    if(!validSweep||!sweepField||sweepBusy)return;
    const {min,max,key}=sweepField;
    const values=Array.from({length:sweepSteps},(_,i)=>i===0?min:i===sweepSteps-1?max:min+(max-min)*i/(sweepSteps-1));
    setSweepReplayDoc(null);
    sweepTask.start(plugin.meta.id,{paramKey:key,values,baseParams:{...params},steps:sweepSimSteps,dt:1/120});
  };

  const [assetRecords,setAssetRecords]=useState<VaultRecord[]>([]);
  const [assetTitle,setAssetTitle]=useState('');
  const [assetBusy,setAssetBusy]=useState(false);
  const [assetNotice,setAssetNotice]=useState<string|null>(null);
  const [assetError,setAssetError]=useState<string|null>(null);
  const [lastSavedId,setLastSavedId]=useState<string|null>(null);
  const assetSequence=useRef(0);
  const assetLock=useRef(false);
  useEffect(()=>()=>{assetSequence.current++;assetLock.current=false;},[]);
  const runAssetAction=async(action:(current:()=>boolean)=>Promise<void>)=>{
    if(assetLock.current)return;
    assetLock.current=true;
    const sequence=++assetSequence.current;
    const current=()=>sequence===assetSequence.current;
    setAssetBusy(true);setAssetError(null);setAssetNotice(null);setLastSavedId(null);
    try{await action(current);}
    catch(error){if(current())setAssetError(error instanceof Error?error.message:String(error));}
    finally{if(current()){assetLock.current=false;setAssetBusy(false);}}
  };
  const refreshAssets=()=>runAssetAction(async current=>{
    const records=await sharedVaultStore.listAll();
    if(current()){
      setAssetRecords(records.filter(record=>record.kind==='experiment'));
      if(sharedVaultStore.rejectedRecordCount)setAssetError('已隔离 '+sharedVaultStore.rejectedRecordCount+' 条结构损坏的资产，原记录未修改。');
    }
  });
  const saveAsset=(evidence:unknown,defaultTitle:string)=>runAssetAction(async current=>{
    const title=(assetTitle.trim()||defaultTitle).slice(0,160);
    const document=await createExperimentDocument({id:crypto.randomUUID(),title,createdAt:new Date().toISOString()},evidence);
    if(!current())return;
    const saved=await sharedVaultStore.saveExperiment(document);
    if(current()){
      setLastSavedId(document.id);
      setAssetTitle('');
      setAssetNotice(saved.persistence==='indexeddb'?'已保存独立实验快照 · '+title:'仅保存于本页会话内存，刷新前请导出 · '+title);
    }
  });
  const openSaved=(id:string)=>runAssetAction(async current=>{
    const opened=await sharedVaultStore.openExperiment(id);
    if(!opened)throw new Error('找不到实验资产。');
    if(!current())return;
    const {document,evidence,persistence}=opened;
    const location=persistence==='memory'?'（会话内存读取，不能确认磁盘持久化）':'';
    if(document.evidenceKind==='csv-fit'){
      const record=replayCsvExperiment(evidence);
      csvReadSequence.current++;
      sweepTask.cancel();
      setCsvImportError(null);setCsvReplayNotice(true);
      setCsvInput({text:record.rawCsv,source:record.source});
      setCsvXCol(record.selection.x.header);setCsvYCol(record.selection.y.header);setFitKind(record.fit.kind);
      setTab('csv');
      setAssetNotice('已重新计算保存的 CSV 证据 · '+document.title+'（不证明测量来源真实性）'+location);
    }else{
      setSweepReplayDoc(document);
      setTab('sweep');
      sweepTask.replay(evidence);
      setAssetNotice('已读取原始快照 · '+document.title+location);
    }
  });
  const backupAsset=(id:string,title:string)=>runAssetAction(async current=>{
    const bytes=await sharedVaultStore.exportZipBytes(new Set(['experiment:'+id]));
    if(!current())return;
    const copy=new Uint8Array(bytes.byteLength);copy.set(bytes);
    const url=URL.createObjectURL(new Blob([copy],{type:'application/zip'}));
    const a=document.createElement('a');a.href=url;a.download='physforge-experiment-'+id+'.zip';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
    setAssetNotice('已导出单条实验备份（含原始数据） · '+title);
  });
  const importSweep=(file:File)=>runAssetAction(async current=>{
    sweepTask.reset();setSweepReplayDoc(null);
    if(file.size>EXPERIMENT_EVIDENCE_MAX_BYTES)throw new Error('扫描证据文件超过 2 MiB。');
    const text=await file.text();
    if(!current())return;
    const evidence:unknown=JSON.parse(text);
    setSweepReplayDoc({title:file.name});
    setAssetNotice('已读取扫描 JSON · '+file.name);
    sweepTask.replay(evidence);
  });
  useEffect(()=>{
    if(initialExperimentId)void openSaved(initialExperimentId);
  },[initialExperimentId]);
  const selectTab=(next:LabTab)=>{
    if(assetBusy)return;
    setTab(next);
    if(next==='saved')void refreshAssets();
  };

  return (
    <div
      data-testid="analysis-lab-drawer"
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 backdrop-blur-xs p-4"
    >
      <div
        className="w-full max-w-4xl max-h-[88vh] flex flex-col rounded-2xl border shadow-2xl overflow-hidden"
        style={{
          borderColor: 'var(--pf-border)',
          backgroundColor: 'var(--pf-surface)',
          color: 'var(--pf-text)'
        }}
      >
        <div className="flex items-center justify-between px-4 py-3 border-b" style={{ borderColor: 'var(--pf-border)' }}>
          <div className="flex items-center gap-2 font-bold text-base">
            <Activity className="w-5 h-5 text-sky-400" />
            <span>PhysForge 数据分析实验室（Analysis Lab）</span>
          </div>
          <button
            type="button"
            data-testid="btn-close-analysis-lab"
            onClick={onClose}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab 切换 */}
        <div className="flex flex-wrap gap-1.5 px-4 py-2 border-b" style={{ borderColor: 'var(--pf-border)' }}>
          {(
            [
              { id: 'phase', label: 'X-Y 相图与环路面积' },
              { id: 'csv', label: 'Phyphox / Tracker CSV 拟合' },
              { id: 'fft', label: 'Radix-2 FFT 频谱分析' },
              { id: 'sweep', label: 'Web Worker 多参数扫描' },
              { id: 'saved', label: '实验资产库' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`tab-lab-${t.id}`}
              disabled={assetBusy}
              onClick={() => selectTab(t.id)}
              className={`px-3 py-1.5 rounded-xl text-sm font-semibold border cursor-pointer ${
                tab === t.id ? 'bg-sky-500 text-slate-950 border-sky-400' : ''
              }`}
              style={tab === t.id ? undefined : { borderColor: 'var(--pf-border)' }}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          <div className="space-y-1 text-xs">
            {assetBusy&&<div role="status">正在读取或保存本地实验证据…</div>}
            {assetNotice&&<div data-testid="lab-asset-notice" data-experiment-id={lastSavedId??undefined} role="status" className="text-emerald-300 break-words">{assetNotice}</div>}
            {assetError&&<div data-testid="lab-asset-error" role="alert" className="text-rose-400 break-words">{assetError}</div>}
            {(tab==='csv'||tab==='sweep')&&<label className="flex flex-wrap items-center gap-2">
              <span>新快照标题（可选）</span>
              <input data-testid="lab-asset-title" value={assetTitle} disabled={assetBusy} maxLength={160} onChange={e=>setAssetTitle(e.target.value)}
                className="rounded border bg-transparent px-2 py-1 flex-1 min-w-32" placeholder="留空使用默认标题"/>
            </label>}
          </div>
          {tab==='saved'&&<section data-testid="lab-asset-list" className="space-y-3">
            <div className="flex justify-between items-center gap-2">
              <div className="text-sm">不可覆盖的实验快照 · 打开时重新计算，不改变当前课堂</div>
              <button type="button" data-testid="btn-lab-refresh-assets" disabled={assetBusy} onClick={()=>void refreshAssets()}
                className="rounded-lg border px-3 py-1.5 text-xs cursor-pointer">刷新</button>
            </div>
            <p className="text-xs text-slate-400">原始输入与证据均有 SHA-256；导入/备份在本地 Ctrl+K 资产库完成。哈希一致不代表物理或测量结论已验真。</p>
            {!assetRecords.length&&<div className="text-sm text-slate-400">暂无已列出的实验资产，保存后可在此打开。</div>}
            {assetRecords.map(record=>{
              const doc=record.payload.experiment;
              if(!doc)return null;
              return <div key={doc.id} className="w-full rounded-lg border p-3 flex flex-wrap items-center gap-2">
                <button type="button" data-testid={'lab-asset-'+doc.id} disabled={assetBusy}
                  onClick={()=>void openSaved(doc.id)} className="flex-1 min-w-0 text-left cursor-pointer space-y-1">
                  <div className="font-semibold text-sm break-words">{doc.title}</div>
                  <div className="text-xs text-slate-400">{doc.evidenceKind==='csv-fit'?'CSV 拟合':doc.modelId+' · 扫描'} · {doc.createdAt}</div>
                  <div className="text-xs font-mono text-slate-400">输入 SHA-256: {doc.inputSha256.slice(0,16)}… · 待复算</div>
                </button>
                <button type="button" data-testid={'lab-asset-backup-'+doc.id} disabled={assetBusy}
                  onClick={()=>void backupAsset(doc.id,doc.title)} className="rounded-lg border px-3 py-1.5 text-xs cursor-pointer">
                  单条 ZIP 备份
                </button>
              </div>;
            })}
          </section>}

          {tab === 'phase' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-1.5">
                  <span>X 轴:</span>
                  <select
                    value={phaseXKey}
                    onChange={(e) => setPhaseXKey(e.target.value)}
                    className="rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  >
                    <option value="t">时间 t (s)</option>
                    {channels.map((ch) => (
                      <option key={ch.key} value={ch.key}>
                        {ch.label} ({ch.unit})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <span>Y 轴:</span>
                  <select
                    value={phaseYKey}
                    onChange={(e) => setPhaseYKey(e.target.value)}
                    className="rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  >
                    {channels.map((ch) => (
                      <option key={ch.key} value={ch.key}>
                        {ch.label} ({ch.unit})
                      </option>
                    ))}
                    <option value="t">时间 t (s)</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showLoopArea}
                    onChange={(e) => setShowLoopArea(e.target.checked)}
                  />
                  <span>计算 Green 定理闭合面积 ∮y dx</span>
                </label>
              </div>
              <PhaseXYPlotter
                points={phasePoints}
                xLabel={phaseXKey==='t'?'t (s)':`${channels.find(c=>c.key===phaseXKey)?.label??phaseXKey} (${channels.find(c=>c.key===phaseXKey)?.unit??'—'})`}
                yLabel={phaseYKey==='t'?'t (s)':`${channels.find(c=>c.key===phaseYKey)?.label??phaseYKey} (${channels.find(c=>c.key===phaseYKey)?.unit??'—'})`}
                title={`实时相图轨迹（共 ${phasePoints.length} 采样点，时间蓝→紫红渐变）`}
                showLoopArea={showLoopArea}
                darkTheme={theme === 'chalkboard'}
                width={760}
                height={320}
                onHoverIndex={(idx) => {
                  const point=idx===null?undefined:phasePoints[idx];
                  if(point?.t!==undefined)onScrubTime(point.t);
                }}
              />
            </div>
          )}

          {tab === 'csv' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
                <div className="flex items-center gap-2">
                  <FileSpreadsheet className="w-4 h-4 text-emerald-400" />
                  <span>
                    识别方言:{' '}
                    <code className="px-1.5 py-0.5 rounded bg-slate-800 text-emerald-300">
                      {parsedCsv.ok ? parsedCsv.data.detectedDialect : '格式错误'}
                    </code>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="px-3 py-1 rounded-lg border cursor-pointer text-xs" style={{ borderColor: 'var(--pf-border)' }}>
                    导入 CSV 文件
                    <input
                      type="file"
                      accept=".csv,.txt,.tsv"
                      className="hidden"
                      data-testid="lab-csv-file"
                      onChange={(e) => {
                        const file=e.currentTarget.files?.[0];
                        e.currentTarget.value='';
                        if(file)void importCsv(file);
                      }}
                    />
                  </label>
                  <label className="px-3 py-1 rounded-lg border cursor-pointer text-xs" style={{borderColor:'var(--pf-border)'}}>
                    打开拟合证据 JSON
                    <input type="file" accept=".json,application/json" className="hidden" data-testid="lab-csv-evidence-file"
                      onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importEvidence(file);}}/>
                  </label>
                  <button
                    type="button"
                    data-testid="btn-lab-synthetic-csv" onClick={loadDemo}
                    className="px-3 py-1 rounded-lg border text-xs cursor-pointer"
                    style={{ borderColor: 'var(--pf-border)' }}
                  >
                    载入合成阻尼振子样本
                  </button>
                </div>
              </div>

              <div data-testid="lab-csv-source" className="text-xs text-sky-300 break-all">{csvSourceLabel(csvInput.source)}</div>
              {csvImportError&&<div role="alert" data-testid="lab-csv-import-error" className="text-xs text-rose-400">{csvImportError}</div>}
              {csvReplayNotice&&<div data-testid="lab-csv-replay" role="status" className="text-xs text-emerald-300">已从原始 CSV 重新计算并核对证据；来源真实性仍未核实。</div>}
              <textarea
                data-testid="csv-input-textarea"
                value={csvText}
                onChange={(e) => editCsv(e.target.value)}
                rows={4}
                className="w-full rounded-xl border p-2.5 font-mono text-xs"
                style={{
                  borderColor: 'var(--pf-border)',
                  backgroundColor: 'var(--pf-surface-elevated)'
                }}
              />

              {parsedCsv.ok && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-1">
                    <span>X 列:</span>
                    <select
                      data-testid="lab-csv-x" value={effectiveCsvX}
                      onChange={(e) => {setCsvReplayNotice(false);setCsvXCol(e.target.value);}}
                      className="rounded border px-2 py-1"
                      style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                    >
                      {parsedCsv.data.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1">
                    <span>Y 列:</span>
                    <select
                      data-testid="lab-csv-y" value={effectiveCsvY}
                      onChange={(e) => {setCsvReplayNotice(false);setCsvYCol(e.target.value);}}
                      className="rounded border px-2 py-1"
                      style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                    >
                      {parsedCsv.data.headers.map((h) => (
                        <option key={h} value={h}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="flex items-center gap-1">
                    <span>拟合模型:</span>
                    <select
                      data-testid="select-fit-kind"
                      value={fitKind}
                      onChange={(e) => {setCsvReplayNotice(false);setFitKind(e.target.value as FitKind);}}
                      className="rounded border px-2 py-1"
                      style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                    >
                      <option value="linear">线性拟合 y = kx + b</option>
                      <option value="polynomial">二次多项式拟合</option>
                      <option value="exponential">指数回归 A e^(kx) + C</option>
                      <option value="damped-harmonic">阻尼谐振子 LM 拟合</option>
                    </select>
                  </label>
                </div>
              )}

              {parsedCsv.ok&&<div data-testid="lab-csv-quality" className="text-xs text-slate-400">
                原始数据记录 {parsedCsv.data.rawRowCount} · 无效或缺失单元格 {parsedCsv.data.issues.length} · 保留源单位，不自动换算
              </div>}
              {csvFit.ok ? (
                <div className="space-y-2" data-testid="lab-csv-fit">
                  <div className="rounded-xl border p-2.5 text-xs font-mono space-y-1" style={{ borderColor: 'var(--pf-border)' }}>
                    <div>
                      R² = <span className="text-emerald-400 font-bold">{csvFit.record.fit.rSquared===null?'未定义（Y 恒定）':csvFit.record.fit.rSquared.toFixed(6)}</span> · RMSE ={' '}
                      {csvFit.result.rmse.toExponential(3)}
                    </div>
                    <div className="text-sky-300">{csvFit.result.formulaLatex}</div>
                    <div data-testid="lab-fit-units">X: {csvFit.record.selection.x.unit??'未知'} · Y / RMSE: {csvFit.record.selection.y.unit??'未知'}</div>
                    <div data-testid="lab-fit-sample-count">拟合使用 {csvFit.record.fit.samples.length} 条 · 排除 {csvFit.record.excludedRecords.length} 条</div>
                    <div data-testid="lab-fit-parameters" className="flex flex-wrap gap-2">{csvFit.record.fit.params.map((value,i)=><span key={i}>{csvFit.record.fit.paramLabels[i]} = {value.toPrecision(6)} ({csvFit.record.fit.parameterUnits[i]??'单位未知'})</span>)}</div>
                    {csvFit.record.fit.linearStandardErrors&&<div data-testid="lab-fit-standard-errors" className="text-slate-400">OLS 条件标准误（独立同方差残差假设）：k {csvFit.record.fit.linearStandardErrors.slope.toExponential(3)} · b {csvFit.record.fit.linearStandardErrors.intercept.toExponential(3)}；非仪器不确定度。</div>}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" data-testid="btn-lab-export-csv-fit" onClick={()=>downloadExperiment(csvFit.record,'physforge-csv-fit.json')}
                        className="rounded-lg border px-3 py-1.5 cursor-pointer">导出原始数据与拟合证据 JSON</button>
                      <button type="button" data-testid="btn-lab-save-csv" disabled={assetBusy}
                        onClick={()=>void saveAsset(csvFit.record,'CSV 拟合 · '+csvFit.record.selection.y.header)}
                        className="rounded-lg border px-3 py-1.5 cursor-pointer">保存实验快照</button>
                    </div>
                  </div>
                  <PhaseXYPlotter
                    points={csvFit.record.fit.samples.map(s=>({x:s.x,y:s.y}))}
                    fittedCurve={[...csvFit.record.fit.samples].sort((a,b)=>a.x-b.x).map(s=>({x:s.x,y:s.predicted}))}
                    xLabel={effectiveCsvX}
                    yLabel={effectiveCsvY}
                    fittedLabel={`输入数据 vs ${csvFit.result.kind} 拟合 (R²=${csvFit.record.fit.rSquared?.toFixed(4)??'未定义'})`}
                    darkTheme={theme === 'chalkboard'}
                    width={760}
                    height={250}
                  />
                </div>
              ) : (
                <div data-testid="lab-fit-error" role="alert" className="text-rose-400 text-sm">{csvFit.error}</div>
              )}
            </div>
          )}

          {tab === 'fft' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <label className="flex items-center gap-1.5">
                  <span>信号通道:</span>
                  <select
                    value={fftChannel}
                    onChange={(e) => setFftChannel(e.target.value)}
                    className="rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  >
                    {channels.map((ch) => (
                      <option key={ch.key} value={ch.key}>
                        {ch.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1.5">
                  <span>窗函数:</span>
                  <select
                    value={fftWindow}
                    onChange={(e) => setFftWindow(e.target.value as 'hann' | 'rectangular')}
                    className="rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  >
                    <option value="hann">Hann 窗</option>
                    <option value="rectangular">矩形窗</option>
                  </select>
                </label>
              </div>
              {fftSpectrum ? (
                <div className="space-y-2">
                  <div className="flex flex-wrap gap-2 text-xs font-mono">
                    {fftSpectrum.peaks.map((pk, idx) => (
                      <span
                        key={idx}
                        className="px-2.5 py-1 rounded-lg border border-sky-400/50 bg-sky-500/10 text-sky-300"
                      >
                        峰值 #{idx + 1}: {pk.frequency.toFixed(3)} Hz (|A|={pk.magnitude.toFixed(3)})
                      </span>
                    ))}
                  </div>
                  <PhaseXYPlotter
                    points={fftSpectrum.frequencies.slice(0, Math.min(128, fftSpectrum.frequencies.length)).map((f, i) => ({
                      x: f,
                      y: fftSpectrum.magnitudes[i] ?? 0
                    }))}
                    xLabel="Frequency (Hz)"
                    yLabel="Amplitude"
                    title={`单边幅值频谱 (${fftSpectrum.binCount}-point Radix-2 FFT)`}
                    darkTheme={theme === 'chalkboard'}
                    width={760}
                    height={260}
                  />
                </div>
              ) : (
                <div className="text-sm text-amber-300">
                  {fft.ok?'无频谱':fft.error}
                </div>
              )}
            </div>
          )}

          {tab === 'sweep' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <SlidersHorizontal className="w-4 h-4 text-sky-400" />
                <label className="flex items-center gap-1">
                  <span>当前模型 {plugin.meta.id} · 新扫描参数:</span>
                  <select
                    data-testid="lab-sweep-param" disabled={sweepBusy} value={sweepParamKey}
                    onChange={(e) => setSweepParamKey(e.target.value)}
                    className="rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  >
                    {numericParams.map((f) => (
                      <option key={f.key} value={f.key}>
                        {f.label} ({f.min} ~ {f.max})
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1">
                  <span>采样点数:</span>
                  <input
                    type="number"
                    min={3}
                    max={25}
                    data-testid="lab-sweep-count" disabled={sweepBusy} value={sweepSteps}
                    onChange={(e) => setSweepSteps(Number(e.target.value))}
                    className="w-16 rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  />
                </label>
                <label className="flex items-center gap-1">
                  <span>演化步数:</span>
                  <input
                    type="number"
                    min={30}
                    max={1200}
                    data-testid="lab-sweep-steps" disabled={sweepBusy} value={sweepSimSteps}
                    onChange={(e) => setSweepSimSteps(Number(e.target.value))}
                    className="w-20 rounded border px-2 py-1"
                    style={{ backgroundColor: 'var(--pf-surface-elevated)', borderColor: 'var(--pf-border)' }}
                  />
                </label>
                <button
                  type="button"
                  data-testid="btn-lab-sweep-run" onClick={handleRunSweep}
                  disabled={assetBusy||sweepBusy||!validSweep}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  <span>{sweepBusy ? 'Worker 计算中...' : '后台执行参数扫描'}</span>
                </button>
                <button type="button" data-testid="btn-lab-sweep-cancel" disabled={!sweepBusy} onClick={()=>sweepTask.cancel()}
                  className="rounded-lg border px-3 py-1.5 cursor-pointer disabled:opacity-50">取消扫描</button>
                <label className="rounded-lg border px-3 py-1.5 cursor-pointer text-xs">
                  打开扫描证据 JSON
                  <input type="file" accept=".json,application/json" data-testid="lab-sweep-evidence-file" className="hidden"
                    disabled={assetBusy||sweepBusy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importSweep(file);}}/>
                </label>
              </div>
              <div data-testid="lab-sweep-status" className="text-xs text-slate-400" role="status">{sweepState.status==='running'?'Worker 串行求值中':sweepState.status==='cancelled'?'已取消，未保存部分结果':sweepState.status==='success'?'扫描完成':sweepState.status==='error'?'扫描失败':'尚未运行'}</div>
              {!validSweep&&<div className="text-xs text-amber-300">请选择有效参数及整数点数 3–25、步数 30–1200。</div>}
              {sweepReplayDoc&&<div data-testid="lab-sweep-replay" className="text-xs text-sky-300" data-replay-status={sweepState.status}>
                {sweepState.status==='success'?'已按原始模型版本和参数重新计算并核对证据':sweepState.status==='running'?'正在 Worker 中复算原始实验':sweepState.status==='cancelled'?'复算取消':sweepState.status==='error'?'复算失败，未采用保存的派生结果':'等待复算'} · {sweepReplayDoc.title}（不改变当前课堂）
              </div>}
              {sweepError && <div role="alert" data-testid="lab-sweep-error" className="text-rose-400 text-sm">{sweepError}</div>}
              {sweepResult && (
                <div className="space-y-2" data-testid="lab-sweep-result">
                  <div className="text-xs text-emerald-300 font-mono">
                    仿真生成 · {sweepResult.modelId} v{sweepResult.modelVersion} · {sweepResult.points.length} 组串行求值 · {sweepResult.durationMs.toFixed(1)} ms
                  </div>
                  <div className="text-xs">请求 {sweepResult.requestedSteps} 步 / 每步 {sweepResult.dtSeconds.toPrecision(4)} s；静态解析点不推进时间。</div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" data-testid="btn-lab-export-sweep" onClick={()=>downloadExperiment(sweepResult,'physforge-sweep.json')}
                      className="rounded-lg border px-3 py-1.5 cursor-pointer text-xs">导出扫描证据 JSON</button>
                    <button type="button" data-testid="btn-lab-save-sweep" disabled={assetBusy}
                      onClick={()=>void saveAsset(sweepResult,sweepResult.modelId+' · '+sweepResult.paramKey+' 参数扫描')}
                      className="rounded-lg border px-3 py-1.5 cursor-pointer text-xs">保存实验快照</button>
                  </div>
                  <div className="max-h-60 overflow-auto rounded-xl border text-xs font-mono" style={{ borderColor: 'var(--pf-border)' }}>
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b bg-slate-900/50" style={{ borderColor: 'var(--pf-border)' }}>
                          <th className="p-2">{sweepResult.paramKey} ({sweepResult.paramUnit??'单位未知'})</th>
                          <th className="p-2">实际演化时间 (s)</th>
                          <th className="p-2">事件数</th>
                          <th className="p-2">末态观测摘要</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sweepResult.points.map((pt, i) => (
                          <tr key={i} className="border-b" style={{ borderColor: 'var(--pf-border)' }}>
                            <td className="p-2 font-bold">{pt.paramValue.toPrecision(6)}</td>
                            <td className="p-2">{pt.timeSemantics==='static-analytic'?'静态':pt.finalTime.toPrecision(6)}{pt.halted?' · 终止':''}</td>
                            <td className="p-2">{pt.eventCount}</td>
                            <td className="p-2 truncate max-w-md">
                              {Object.entries(pt.finalObservables)
                                .slice(0, 4)
                                .map(([k,v])=>k+'='+v.toPrecision(5)+' '+(pt.observableUnits[k]??'(单位未知)'))
                                .join(' · ')}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
