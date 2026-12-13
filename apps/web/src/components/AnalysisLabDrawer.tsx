import { IntervalLens } from './IntervalLens.js';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Activity, FileSpreadsheet, Play, SlidersHorizontal, X } from 'lucide-react';
import {
  PhaseXYPlotter,
  buildSpectrumEvidence,
  replaySpectrumEvidence,
  buildExperimentReport,
  type SpectrumEvidence,
  type SpectrumParameterRun,
  type ExperimentReportEvidence,
  buildCsvExperiment,
  replayCsvExperiment,
  EXPERIMENT_JSON_MAX_BYTES,
  csvSourceLabel,
  SYNTHETIC_DAMPED_CSV,
  CSV_LIMITS,
  parsePhysicsCsv,
  type CsvSource,
  type PhaseXYPoint
} from '@physforge/analysis-lab';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import type { ParamRecord } from '@physforge/sim-sdk';
import { SweepTaskController, type SweepTaskState } from '../workers/sweepTask.js';
import { createExperimentDocument, EXPERIMENT_EVIDENCE_MAX_BYTES, type ExperimentDocumentV1, type IntentEvidenceDocumentV1, type VaultRecord } from '@physforge/workspace-vault';
import { sharedVaultStore } from '../lessons/workspaceVault.js';

import type { RecordedTelemetryFrame } from './SimulationStage.js';
import { FitResidualPanel } from './FitResidualPanel.js';
import '../secondary-reference.css';

// Seconds only. Reduced time, synthetic tapes, static comparisons and
// demonstration clocks do not own this instrument.
const secondsOwners = new Set([
  "em-induction-double-rod",
  "mech-shm-resonance",
  "mech-kinematics-chase",
  "mech-block-conveyor",
  "mech-conical-turntable",
  "mech-spring-separation",
  "mech-vertical-circular",
  "comp-rigid-rolling-slip",
  "em-ac-generator-rms",
  "em-lc-rlc-oscillation",
  "em-wireframe-rotation",
  "wave-vibration-coupling"
]);

interface AnalysisLabDrawerProps {
  readonly captureInterval?: () => readonly RecordedTelemetryFrame[];
  readonly locateInterval?: (frame:RecordedTelemetryFrame) => boolean;
  readonly poeMasked?: boolean;
  readonly plugin: AnySimulationPlugin;
  readonly params: ParamRecord;
  readonly frames: readonly RecordedTelemetryFrame[];
  readonly theme: 'chalkboard' | 'projector';
  readonly onScrubTime: (t: number | null) => void;
  readonly initialExperimentId?:string|null;
  readonly intentBaseline?:{modelId:string;modelVersion:string;params:ParamRecord;source:IntentEvidenceDocumentV1}|null;
  readonly onOpenIntentSource?:(text:string)=>void;
  readonly onClose: () => void;
}

type LabTab = 'interval' | 'phase' | 'csv' | 'fft' | 'sweep' | 'saved';
type FitKind = 'linear' | 'polynomial' | 'exponential' | 'damped-harmonic';

function downloadExperiment(record: unknown, filename: string) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(record,null,2)], {type:'application/json'}));
  const a = document.createElement('a');
  a.href=url; a.download=filename; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}

function downloadReport(evidence:ExperimentReportEvidence,title:string){
  const html=buildExperimentReport(evidence,{title,exportedAt:new Date().toISOString()});
  const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));
  const a=document.createElement('a');a.href=url;a.download='physforge-experiment-report.html';a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
function formatEvidenceKind(kind:ExperimentDocumentV1['evidenceKind']){
  return kind==='csv-fit'?'CSV 拟合':kind==='fft-spectrum'?'FFT 频谱':'参数扫描';
}

export const AnalysisLabDrawer: React.FC<AnalysisLabDrawerProps> = ({
  plugin,
  params,
  frames,
  theme,
  onScrubTime,
  initialExperimentId,intentBaseline,onOpenIntentSource,captureInterval,locateInterval,poeMasked,
  onClose
}) => {
  const [intervalFrames,setIntervalFrames]=useState<readonly RecordedTelemetryFrame[]>([]);
  const measurable = secondsOwners.has(plugin.meta.id) && !!captureInterval && !!locateInterval;
  const [tab, setTab] = useState<LabTab>(initialExperimentId?'saved':intentBaseline?'sweep':'phase');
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
  const [fftRemoveDc,setFftRemoveDc]=useState(true);
  const [reopenedSpectrum,setReopenedSpectrum]=useState<SpectrumEvidence|null>(null);
  const [fftImportError,setFftImportError]=useState<string|null>(null);

  // Parameter sweep state
  const numericParams = useMemo(
    () => (plugin.getParamFields?.(params) ?? plugin.paramSchema).filter((f) => f.kind === 'number'),
    [plugin, params]
  );
  const [sweepParamKey, setSweepParamKey] = useState<string>(numericParams[0]?.key ?? '');
  const [sweepSteps, setSweepSteps] = useState<number>(8);
  const [sweepSimSteps, setSweepSimSteps] = useState<number>(180);
  const [sweepState, setSweepState] = useState<SweepTaskState>({status:'idle'});
  const [sweepSource,setSweepSource]=useState<IntentEvidenceDocumentV1|undefined>(undefined);
  const [sweepReplayDoc,setSweepReplayDoc]=useState<Pick<ExperimentDocumentV1,'title'>|null>(null);
  const sweepTask = useMemo(()=>new SweepTaskController(
    ()=>new Worker(new URL('../workers/sweep.worker.ts',import.meta.url),{type:'module'}),setSweepState),[]);
  useEffect(()=>()=>sweepTask.dispose(),[sweepTask]);
  // An open drawer must not publish a previous model's result into a new context.
  const sweepContext=JSON.stringify([plugin.meta.id,params]);
  useEffect(()=>{sweepTask.reset();setSweepReplayDoc(null);setSweepSource(undefined);},[sweepTask,sweepContext]);
  const sweepBusy=sweepState.status==='running';
  const sweepResult=sweepState.status==='success'?sweepState.result:null;
  const sweepError=sweepState.status==='error'?sweepState.error:null;
  const sweepField=numericParams.find(f=>f.key===sweepParamKey);
  const intentBaselineMatches=!intentBaseline||(plugin.meta.id===intentBaseline.modelId&&plugin.meta.version===intentBaseline.modelVersion&&
    Object.keys(params).length===Object.keys(intentBaseline.params).length&&Object.entries(intentBaseline.params).every(([key,value])=>params[key]===value));
  const validSweep=Boolean(intentBaselineMatches&&sweepField&&sweepField.max>sweepField.min&&Number.isInteger(sweepSteps)&&sweepSteps>=3&&sweepSteps<=25&&Number.isInteger(sweepSimSteps)&&sweepSimSteps>=30&&sweepSimSteps<=1200);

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
    if(reopenedSpectrum)return {ok:true as const,evidence:reopenedSpectrum};
    if(frames.length<8||!fftChannel)return {ok:false as const,error:'请先运行仿真，累计至少 8 帧有效采样。'};
    try{
      const first=frames[0]?.context;
      if(!first||first.modelId!==plugin.meta.id||first.modelVersion!==plugin.meta.version||
        frames.some(f=>!f.context||f.context.modelId!==first.modelId||f.context.modelVersion!==first.modelVersion))
        throw new Error('采样来源不完整或模型不一致，请重新运行当前模型。');
      const unit=first.units[fftChannel]??null;
      if(frames.some(f=>(f.context?.units[fftChannel]??null)!==unit))throw new Error('所选通道在采样过程中单位发生改变。');
      const parameterRuns:SpectrumParameterRun[]=[];
      let previousKey:string|null=null,previousContext:RecordedTelemetryFrame['context'];
      frames.forEach((f,index)=>{
        const context=f.context!;
        if(context===previousContext)return;
        previousContext=context;
        const entries=Object.entries(context.params).sort(([a],[b])=>a<b?-1:a>b?1:0);
        const key=JSON.stringify(entries);
        if(key===previousKey)return;
        previousKey=key;
        parameterRuns.push({startIndex:index,params:Object.fromEntries(entries)});
      });
      const configuration=parameterRuns.length===1?'constant-at-samples' as const:'varied-at-samples' as const;
      const samples=frames.map(f=>{
        const value=f.observables[fftChannel];
        if(typeof value!=='number'||!Number.isFinite(value))throw new Error('所选通道存在缺值，不以零补齐。');
        return {t:f.t,value};
      });
      const evidence=buildSpectrumEvidence({modelId:first.modelId,modelVersion:first.modelVersion,channel:fftChannel,unit,
        configuration,parameterRuns,samples,window:fftWindow,removeDc:fftRemoveDc});
      return {ok:true as const,evidence};
    }catch(error){return {ok:false as const,error:error instanceof Error?error.message:String(error)};}
  },[frames,fftChannel,fftWindow,fftRemoveDc,reopenedSpectrum,plugin.meta.id,plugin.meta.version]);
  const fftEvidence=fft.ok?fft.evidence:null;
  const fftSpectrum=fftEvidence?.spectrum??null;

  const handleRunSweep=()=>{
    if(!validSweep||!sweepField||sweepBusy)return;
    const {min,max,key}=sweepField;
    const values=Array.from({length:sweepSteps},(_,i)=>i===0?min:i===sweepSteps-1?max:min+(max-min)*i/(sweepSteps-1));
    setSweepReplayDoc(null);setSweepSource(intentBaseline?.source);
    sweepTask.start(plugin.meta.id,{paramKey:key,values,baseParams:{...(intentBaseline?.params??params)},steps:sweepSimSteps,dt:1/120});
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
    const source=evidence===sweepResult?sweepSource:undefined;
    const validate=source?(await import('@physforge/ai-copilot')).readIntentEvidence:undefined;
    const document=await createExperimentDocument({id:crypto.randomUUID(),title,createdAt:new Date().toISOString()},evidence,source,validate);
    if(!current())return;
    const saved=await sharedVaultStore.saveExperiment(document);
    const opened=await sharedVaultStore.openExperiment(document.id);
    if(!opened||opened.persistence!==saved.persistence||JSON.stringify(opened.document)!==JSON.stringify(document))throw Error('实验保存后回读不一致。');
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
    }else if(document.evidenceKind==='fft-spectrum'){
      const spectrum=replaySpectrumEvidence(evidence);
      sweepTask.cancel();setReopenedSpectrum(spectrum);setFftImportError(null);setTab('fft');
      setAssetNotice('已从保留的原始采样重新计算 FFT · '+document.title+location);
    }else{
      setSweepReplayDoc(document);setSweepSource(document.sourceIntent);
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
    sweepTask.reset();setSweepReplayDoc(null);setSweepSource(undefined);
    if(file.size>EXPERIMENT_EVIDENCE_MAX_BYTES)throw new Error('扫描证据文件超过 2 MiB。');
    const text=await file.text();
    if(!current())return;
    const evidence:unknown=JSON.parse(text);
    setSweepReplayDoc({title:file.name});
    setAssetNotice('已读取扫描 JSON · '+file.name);
    sweepTask.replay(evidence);
  });
  const importSpectrum=(file:File)=>runAssetAction(async current=>{
    setFftImportError(null);
    try{
      if(file.size>EXPERIMENT_EVIDENCE_MAX_BYTES)throw new Error('FFT 证据文件超过 2 MiB。');
      const text=await file.text();
      if(!current())return;
      const record=replaySpectrumEvidence(JSON.parse(text));
      setReopenedSpectrum(record);
      setAssetNotice('已从原始采样重新计算 FFT · '+file.name);
    }catch(error){if(current())setFftImportError(error instanceof Error?error.message:String(error));}
  });
  useEffect(()=>{
    if(initialExperimentId)void openSaved(initialExperimentId);
  },[initialExperimentId]);
  const concise:Record<LabTab,string> = {
    interval:'两点测量',phase:'相图与面积',csv:'CSV 拟合',
    fft:'FFT 频谱',sweep:'参数扫描',saved:'实验资产库'
  };
  const selectTab=(next:LabTab)=>{
    if(assetBusy)return;
    if (next==='interval' && measurable && !poeMasked) setIntervalFrames(captureInterval());
    setTab(next);
    if(next==='saved')void refreshAssets();
  };

  return (
    <div
      data-testid="analysis-lab-drawer"
      className="pf-sec-backdrop fixed inset-0 z-40 flex items-center justify-center p-4"
    >
      <div
        className="pf-sec-modal-shell flex flex-col overflow-hidden"
      >
        <div className="pf-sec-header">
          <div className="pf-sec-title">
            <Activity className="w-5 h-5" style={{ color: 'var(--pf-ref-cyan)' }} />
            <span>PhysForge 数据分析实验室（Analysis Lab）</span>
          </div>
          <button
            type="button"
            data-testid="btn-close-analysis-lab"
            onClick={onClose}
            className="pf-sec-btn p-1.5"
            aria-label="关闭数据分析实验室"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab 切换 */}
        <div className="pf-sec-toolbar">
          {(
            [
              { id: 'interval', label: '两点测量' },
              { id: 'phase', label: 'X-Y 相图与环路面积' },
              { id: 'csv', label: 'Phyphox / Tracker CSV 拟合' },
              { id: 'fft', label: 'Radix-2 FFT 频谱分析' },
              { id: 'sweep', label: 'Web Worker 多参数扫描' },
              { id: 'saved', label: '实验资产库' }
            ] as const
          ).filter(t=>t.id!=='interval'||measurable).map((t) => (
            <button
              key={t.id}
              type="button" title={t.label} aria-label={t.label} aria-pressed={tab===t.id}
              data-testid={`tab-lab-${t.id}`}
              disabled={assetBusy}
              onClick={() => selectTab(t.id)}
              className={`pf-sec-tab ${tab === t.id ? 'pf-sec-tab-active' : ''}`}
            >
              {concise[t.id]}
            </button>
          ))}
        </div>

        <div className="p-4 overflow-y-auto flex-1 space-y-4">
          {tab==='interval' && measurable && <IntervalLens
            frames={intervalFrames}
            channels={plugin.meta.id==='em-induction-double-rod'&&params.rodMode==='single'
              ? channels.filter(c=>c.key!=='v2') : channels}
            modelId={plugin.meta.id} version={plugin.meta.version} params={params}
            masked={!!poeMasked} onLocate={i=>!!intervalFrames[i]&&locateInterval(intervalFrames[i])} />}
          <div className="space-y-1.5 text-xs">
            {intentBaseline&&<div data-testid="lab-intent-baseline" className="pf-sec-recessed p-2 text-xs break-words">{intentBaselineMatches?'来自当前独立验证的场景初态':'当前模型或参数已变化，不能继续使用原验证初态扫描。'} · {intentBaseline.modelId} v{intentBaseline.modelVersion}。未导入旧采样；扫参结果是新的仿真实验，不继承 AI 验证结论。</div>}
            {assetBusy&&<div role="status" style={{ color: 'var(--pf-ref-cyan)' }}>正在读取或保存本地实验证据…</div>}
            {assetNotice&&<div data-testid="lab-asset-notice" data-experiment-id={lastSavedId??undefined} role="status" className="break-words font-medium" style={{ color: 'var(--pf-ref-emerald)' }}>{assetNotice}</div>}
            {assetError&&<div data-testid="lab-asset-error" role="alert" className="break-words font-medium" style={{ color: 'var(--pf-ref-coral)' }}>{assetError}</div>}
            {(tab==='csv'||tab==='sweep'||tab==='fft')&&<label className="flex flex-wrap items-center gap-2">
              <span style={{ color: 'var(--pf-ref-text-secondary)' }}>新快照标题（可选）</span>
              <input data-testid="lab-asset-title" value={assetTitle} disabled={assetBusy} maxLength={160} onChange={e=>setAssetTitle(e.target.value)}
                className="pf-sec-input px-2.5 py-1 flex-1 min-w-32" placeholder="留空使用默认标题"/>
            </label>}
          </div>
          {tab==='saved'&&<section data-testid="lab-asset-list" className="space-y-3">
            <div className="flex justify-between items-center gap-2">
              <div className="text-sm font-medium">不可覆盖的实验快照 · 打开时重新计算，不改变当前课堂</div>
              <button type="button" data-testid="btn-lab-refresh-assets" disabled={assetBusy} onClick={()=>void refreshAssets()}
                className="pf-sec-btn px-3 py-1.5 text-xs">刷新</button>
            </div>
            <p className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>原始输入与证据均有 SHA-256；导入/备份在本地 Ctrl+K 资产库完成。哈希一致不代表物理或测量结论已验真。</p>
            {!assetRecords.length&&<div className="text-sm" style={{ color: 'var(--pf-ref-text-muted)' }}>暂无已列出的实验资产，保存后可在此打开。</div>}
            {assetRecords.map(record=>{
              const doc=record.payload.experiment;
              if(!doc)return null;
              return <div key={doc.id} className="pf-sec-card w-full p-3 flex flex-wrap items-center gap-2">
                <button type="button" data-testid={'lab-asset-'+doc.id} disabled={assetBusy}
                  onClick={()=>void openSaved(doc.id)} className="flex-1 min-w-0 text-left cursor-pointer space-y-1">
                  <div className="font-semibold text-sm break-words">{doc.title}</div>
                  <div className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>{formatEvidenceKind(doc.evidenceKind)} · {doc.modelId} · {doc.createdAt}</div>
                  {doc.sourceIntent&&<div className="text-xs" style={{ color: 'var(--pf-ref-cyan)' }}>含独立历史 AI 来源 · 待复算</div>}
                  <div className="pf-sec-mono text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>输入 SHA-256: {doc.inputSha256.slice(0,16)}… · 待复算</div>
                </button>
                <button type="button" data-testid={'lab-asset-backup-'+doc.id} disabled={assetBusy}
                  onClick={()=>void backupAsset(doc.id,doc.title)} className="pf-sec-btn px-3 py-1.5 text-xs">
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
                    className="pf-sec-select px-2.5 py-1"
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
                    className="pf-sec-select px-2.5 py-1"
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
              <PhaseXYPlotter responsive
                points={phasePoints} testId="lab-phase-plot"
                xLabel={phaseXKey==='t'?'t (s)':`${channels.find(c=>c.key===phaseXKey)?.label??phaseXKey} (${channels.find(c=>c.key===phaseXKey)?.unit??'—'})`}
                yLabel={phaseYKey==='t'?'t (s)':`${channels.find(c=>c.key===phaseYKey)?.label??phaseYKey} (${channels.find(c=>c.key===phaseYKey)?.unit??'—'})`}
                title={`实时相图轨迹（共 ${phasePoints.length} 采样点，时间蓝→紫红渐变）`}
                showLoopArea={showLoopArea}
                darkTheme={theme === 'chalkboard'}
                width={760}
                height={240}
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
                  <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--pf-ref-emerald)' }} />
                  <span>
                    识别方言:{' '}
                    <code className="pf-sec-badge-emerald pf-sec-mono px-1.5 py-0.5 rounded-[6px] text-xs">
                      {parsedCsv.ok ? parsedCsv.data.detectedDialect : '格式错误'}
                    </code>
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  <label className="pf-sec-btn px-3 py-1 text-xs">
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
                  <label className="pf-sec-btn px-3 py-1 text-xs">
                    打开拟合证据 JSON
                    <input type="file" accept=".json,application/json" className="hidden" data-testid="lab-csv-evidence-file"
                      onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importEvidence(file);}}/>
                  </label>
                  <button
                    type="button"
                    data-testid="btn-lab-synthetic-csv" onClick={loadDemo}
                    className="pf-sec-btn px-3 py-1 text-xs"
                  >
                    载入合成阻尼振子样本
                  </button>
                </div>
              </div>

              <div data-testid="lab-csv-source" className="text-xs break-all" style={{ color: 'var(--pf-ref-cyan)' }}>{csvSourceLabel(csvInput.source)}</div>
              {csvImportError&&<div role="alert" data-testid="lab-csv-import-error" className="text-xs" style={{ color: 'var(--pf-ref-coral)' }}>{csvImportError}</div>}
              {csvReplayNotice&&<div data-testid="lab-csv-replay" role="status" className="text-xs" style={{ color: 'var(--pf-ref-emerald)' }}>已从原始 CSV 重新计算并核对证据；来源真实性仍未核实。</div>}
              <textarea
                data-testid="csv-input-textarea"
                value={csvText}
                onChange={(e) => editCsv(e.target.value)}
                rows={4}
                className="pf-sec-textarea pf-sec-mono w-full p-2.5 text-xs"
              />

              {parsedCsv.ok && (
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <label className="flex items-center gap-1">
                    <span>X 列:</span>
                    <select
                      data-testid="lab-csv-x" value={effectiveCsvX}
                      onChange={(e) => {setCsvReplayNotice(false);setCsvXCol(e.target.value);}}
                      className="pf-sec-select px-2 py-1"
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
                      className="pf-sec-select px-2 py-1"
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
                      className="pf-sec-select px-2 py-1"
                    >
                      <option value="linear">线性拟合 y = kx + b</option>
                      <option value="polynomial">二次多项式拟合</option>
                      <option value="exponential">指数回归 A e^(kx) + C</option>
                      <option value="damped-harmonic">阻尼谐振子 LM 拟合</option>
                    </select>
                  </label>
                </div>
              )}

              {parsedCsv.ok&&<div data-testid="lab-csv-quality" className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>
                原始数据记录 {parsedCsv.data.rawRowCount} · 无效或缺失单元格 {parsedCsv.data.issues.length} · 保留源单位，不自动换算
              </div>}
              {csvFit.ok ? (
                <div className="space-y-2" data-testid="lab-csv-fit">
                  <div className="pf-sec-card pf-sec-mono p-3 text-xs space-y-1">
                    <div>
                      R² = <span className="font-bold" style={{ color: 'var(--pf-ref-emerald)' }}>{csvFit.record.fit.rSquared===null?'未定义（Y 恒定）':csvFit.record.fit.rSquared.toFixed(6)}</span> · RMSE ={' '}
                      {csvFit.result.rmse.toExponential(3)}
                    </div>
                    <div style={{ color: 'var(--pf-ref-cyan)' }}>{csvFit.result.formulaLatex}</div>
                    <div data-testid="lab-fit-units">X: {csvFit.record.selection.x.unit??'未知'} · Y / RMSE: {csvFit.record.selection.y.unit??'未知'}</div>
                    <div data-testid="lab-fit-sample-count">拟合使用 {csvFit.record.fit.samples.length} 条 · 排除 {csvFit.record.excludedRecords.length} 条</div>
                    <div data-testid="lab-fit-parameters" className="flex flex-wrap gap-2">{csvFit.record.fit.params.map((value,i)=><span key={i}>{csvFit.record.fit.paramLabels[i]} = {value.toPrecision(6)} ({csvFit.record.fit.parameterUnits[i]??'单位未知'})</span>)}</div>
                    {csvFit.record.fit.linearStandardErrors&&<div data-testid="lab-fit-standard-errors" style={{ color: 'var(--pf-ref-text-muted)' }}>OLS 条件标准误（独立同方差残差假设）：k {csvFit.record.fit.linearStandardErrors.slope.toExponential(3)} · b {csvFit.record.fit.linearStandardErrors.intercept.toExponential(3)}；非仪器不确定度。</div>}
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button type="button" data-testid="btn-lab-export-csv-fit" onClick={()=>downloadExperiment(csvFit.record,'physforge-csv-fit.json')}
                        className="pf-sec-btn px-3 py-1.5">导出原始数据与拟合证据 JSON</button>
                      <button type="button" data-testid="btn-lab-save-csv" disabled={assetBusy}
                        onClick={()=>void saveAsset(csvFit.record,'CSV 拟合 · '+csvFit.record.selection.y.header)}
                        className="pf-sec-btn px-3 py-1.5">保存实验快照</button>
                      <button type="button" data-testid="btn-lab-report-csv" onClick={()=>downloadReport(csvFit.record,assetTitle.trim()||'CSV 拟合实验报告')}
                        className="pf-sec-btn px-3 py-1.5">导出可打印报告 HTML</button>
                    </div>
                  </div>
                  <PhaseXYPlotter responsive
                    points={csvFit.record.fit.samples.map(s=>({x:s.x,y:s.y}))}
                    pointMode="scatter" testId="lab-fit-plot"
                    fittedCurve={[...csvFit.record.fit.samples].sort((a,b)=>a.x-b.x).map(s=>({x:s.x,y:s.predicted}))}
                    xLabel={effectiveCsvX}
                    yLabel={effectiveCsvY}
                    fittedLabel={`输入数据 vs ${csvFit.result.kind} 拟合 (R²=${csvFit.record.fit.rSquared?.toFixed(4)??'未定义'})`}
                    darkTheme={theme === 'chalkboard'}
                    width={760}
                    height={250}
                  />
                  <FitResidualPanel record={csvFit.record} darkTheme={theme==='chalkboard'}/>
                </div>
              ) : (
                <div data-testid="lab-fit-error" role="alert" className="text-sm" style={{ color: 'var(--pf-ref-coral)' }}>{csvFit.error}</div>
              )}
            </div>
          )}

          {tab === 'fft' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                {!reopenedSpectrum&&<>
                  <label className="flex items-center gap-1.5">
                    <span>信号通道:</span>
                    <select data-testid="lab-fft-channel" value={fftChannel}
                      onChange={e=>setFftChannel(e.target.value)} className="pf-sec-select px-2.5 py-1">
                      {channels.map(ch=><option key={ch.key} value={ch.key}>{ch.label}</option>)}
                    </select>
                  </label>
                  <label className="flex items-center gap-1.5">
                    <span>窗函数:</span>
                    <select data-testid="lab-fft-window" value={fftWindow} onChange={e=>setFftWindow(e.target.value as 'hann'|'rectangular')}
                      className="pf-sec-select px-2.5 py-1">
                      <option value="hann">Hann 窗</option><option value="rectangular">矩形窗</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-1"><input type="checkbox" data-testid="lab-fft-remove-dc" checked={fftRemoveDc} onChange={e=>setFftRemoveDc(e.target.checked)}/>去均值</label>
                </>}
                {reopenedSpectrum&&<button type="button" data-testid="btn-lab-fft-current" onClick={()=>{setReopenedSpectrum(null);setFftImportError(null);}}
                  className="pf-sec-btn px-2.5 py-1">返回当前仿真采样</button>}
                <label className="pf-sec-btn px-2.5 py-1 text-xs">打开 FFT 证据 JSON
                  <input type="file" accept=".json,application/json" data-testid="lab-fft-evidence-file" className="hidden" disabled={assetBusy}
                    onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importSpectrum(file);}}/>
                </label>
              </div>
              {fftImportError&&<div role="alert" data-testid="lab-fft-import-error" className="text-sm" style={{ color: 'var(--pf-ref-coral)' }}>{fftImportError}</div>}
              {fftSpectrum&&fftEvidence ? (
                <div className="space-y-3" data-testid="lab-fft-result">
                  <div data-testid="lab-fft-source" className="text-xs">
                    {reopenedSpectrum?'已从保存序列复算':'当前保留的仿真采样'}（非实测） · {fftEvidence.input.modelId} v{fftEvidence.input.modelVersion} · {fftEvidence.input.channel} [{fftEvidence.input.unit??'单位未知'}]
                    <div style={{ color: 'var(--pf-ref-text-muted)' }}>{fftEvidence.input.configuration==='constant-at-samples'?'采样点参数一致，不保证间隔内无变化':fftEvidence.input.configuration==='varied-at-samples'?'采样点参数曾变化':'历史配置未知'}</div>
                  </div>
                  <dl data-testid="lab-fft-metadata" className="pf-sec-card pf-sec-mono grid grid-cols-2 sm:grid-cols-3 gap-2 p-3 text-xs">
                    {[
                      ['样本数 / FFT 长度',fftSpectrum.sampleCount+' / '+fftSpectrum.binCount],
                      ['采样间隔 Δt',fftSpectrum.dtSeconds.toPrecision(5)+' s'],
                      ['记录时间跨度',fftSpectrum.durationSeconds.toPrecision(5)+' s'],
                      ['采样率',fftSpectrum.sampleRate.toPrecision(5)+' Hz'],
                      ['Nyquist 频率',fftSpectrum.nyquistHz.toPrecision(5)+' Hz'],
                      ['频点间隔',fftSpectrum.binSpacingHz.toPrecision(5)+' Hz'],
                      ['1/(NΔt)',fftSpectrum.rayleighHz.toPrecision(5)+' Hz'],
                      ['等效噪声带宽',fftSpectrum.equivalentNoiseBandwidthHz.toPrecision(5)+' Hz'],
                      ['窗函数 / 相干增益',fftSpectrum.window+' / '+fftSpectrum.coherentGain.toPrecision(5)],
                      ['去均值',fftSpectrum.removeDc?'是，移除 '+fftSpectrum.removedMean.toPrecision(5):'否'],
                      ['最大间隔偏差',(fftEvidence.maxRelativeIntervalDeviation*100).toPrecision(3)+'%（容差 1%）'],
                      ['参数记录段',String(fftEvidence.input.parameterRuns.length)]
                    ].map(([label,value])=><div key={label}><dt style={{ color: 'var(--pf-ref-text-muted)' }}>{label}</dt><dd className="break-words">{value}</dd></div>)}
                  </dl>
                  {fftEvidence.input.parameterRuns.length>0&&<details className="pf-sec-recessed p-2 text-xs">
                    <summary className="cursor-pointer">实际采样参数记录（{fftEvidence.input.parameterRuns.length} 段；完整历史见 JSON）</summary>
                    <pre className="pf-sec-mono whitespace-pre-wrap break-all max-h-36 overflow-auto">{JSON.stringify(fftEvidence.input.parameterRuns.slice(0,20),null,2)}{fftEvidence.input.parameterRuns.length>20?'\n…其余段见 JSON':''}</pre>
                  </details>}
                  <div className="pf-sec-mono flex flex-wrap gap-2 text-xs">
                    {fftSpectrum.peaks.map((pk,idx)=><span key={pk.binIndex} className="pf-sec-badge-cyan px-2.5 py-1 rounded-[8px]">
                      峰值 #{idx+1}: {pk.frequency.toPrecision(6)} Hz（频点幅值 {pk.magnitude.toPrecision(6)} {fftEvidence.input.unit??'单位未知'}）
                    </span>)}
                    {!fftSpectrum.peaks.length&&<span>未检测到非直流局部峰值。</span>}
                  </div>
                  <PhaseXYPlotter responsive points={fftSpectrum.frequencies.map((f,i)=>({x:f,y:fftSpectrum.magnitudes[i]!}))}
                    xLabel="频率 (Hz)" yLabel={'单边幅值 ('+(fftEvidence.input.unit??'未知')+')'} zeroBaseline nonnegativeSpectrum
                    title="完整频谱 · DC 至 Nyquist" testId="lab-fft-plot" darkTheme={theme==='chalkboard'} width={760} height={260}/>
                  <p className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>单边幅值，非 RMS/PSD；零填充仅缩小频点间隔，不增加真实分辨能力。峰值插值不是独立测量。复算仅处理保存序列，不重演原仿真。</p>
                  <div className="flex flex-wrap gap-2 text-xs">
                    <button type="button" data-testid="btn-lab-export-fft" onClick={()=>downloadExperiment(fftEvidence,'physforge-fft.json')} className="pf-sec-btn px-3 py-1.5">导出 FFT 证据 JSON</button>
                    <button type="button" data-testid="btn-lab-save-fft" disabled={assetBusy} onClick={()=>void saveAsset(fftEvidence,fftEvidence.input.modelId+' · '+fftEvidence.input.channel+' FFT')} className="pf-sec-btn px-3 py-1.5">保存实验快照</button>
                    <button type="button" data-testid="btn-lab-report-fft" onClick={()=>downloadReport(fftEvidence,assetTitle.trim()||'FFT 实验报告')} className="pf-sec-btn px-3 py-1.5">导出可打印报告 HTML</button>
                  </div>
                </div>
              ) : (
                <div data-testid="lab-fft-error" role="alert" className="text-sm" style={{ color: 'var(--pf-ref-amber)' }}>{fft.ok?'无频谱':fft.error}</div>
              )}
            </div>
          )}

          {tab === 'sweep' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-3 text-sm">
                <SlidersHorizontal className="w-4 h-4" style={{ color: 'var(--pf-ref-cyan)' }} />
                <label className="flex items-center gap-1">
                  <span>当前模型 {plugin.meta.id} · 新扫描参数:</span>
                  <select
                    data-testid="lab-sweep-param" disabled={sweepBusy} value={sweepParamKey}
                    onChange={(e) => setSweepParamKey(e.target.value)}
                    className="pf-sec-select px-2.5 py-1"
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
                    className="pf-sec-input pf-sec-mono w-16 px-2 py-1"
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
                    className="pf-sec-input pf-sec-mono w-20 px-2 py-1"
                  />
                </label>
                <button
                  type="button"
                  data-testid="btn-lab-sweep-run" onClick={handleRunSweep}
                  disabled={assetBusy||sweepBusy||!validSweep}
                  className="pf-sec-btn-primary px-3.5 py-1.5 text-sm"
                >
                  <Play className="w-4 h-4" />
                  <span>{sweepBusy ? 'Worker 计算中...' : '后台执行参数扫描'}</span>
                </button>
                <button type="button" data-testid="btn-lab-sweep-cancel" disabled={!sweepBusy} onClick={()=>sweepTask.cancel()}
                  className="pf-sec-btn px-3 py-1.5">取消扫描</button>
                <label className="pf-sec-btn px-3 py-1.5 text-xs">
                  打开扫描证据 JSON
                  <input type="file" accept=".json,application/json" data-testid="lab-sweep-evidence-file" className="hidden"
                    disabled={assetBusy||sweepBusy} onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)void importSweep(file);}}/>
                </label>
              </div>
              <div data-testid="lab-sweep-status" className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }} role="status">{sweepState.status==='running'?'Worker 串行求值中':sweepState.status==='cancelled'?'已取消，未保存部分结果':sweepState.status==='success'?'扫描完成':sweepState.status==='error'?'扫描失败':'尚未运行'}</div>
              {!validSweep&&<div className="text-xs" style={{ color: 'var(--pf-ref-amber)' }}>请选择有效参数及整数点数 3–25、步数 30–1200。</div>}
              {sweepReplayDoc&&<div data-testid="lab-sweep-replay" className="text-xs" style={{ color: 'var(--pf-ref-cyan)' }} data-replay-status={sweepState.status}>
                {sweepState.status==='success'?'已按原始模型版本和参数重新计算并核对证据':sweepState.status==='running'?'正在 Worker 中复算原始实验':sweepState.status==='cancelled'?'复算取消':sweepState.status==='error'?'复算失败，未采用保存的派生结果':'等待复算'} · {sweepReplayDoc.title}（不改变当前课堂）
              </div>}
              {sweepError && <div role="alert" data-testid="lab-sweep-error" className="text-sm" style={{ color: 'var(--pf-ref-coral)' }}>{sweepError}</div>}
              {sweepResult && (
                <div className="space-y-2" data-testid="lab-sweep-result">
                  {sweepSource&&<div data-testid="lab-sweep-source-intent" className="pf-sec-recessed p-2 text-xs break-words space-y-1"><div>历史 AI 初态来源 · 新扫描不继承验证状态；保存快照及 ZIP 时一并保存完整源证据。</div><div className="pf-sec-mono">源证据 SHA-256：{sweepSource.evidenceSha256}</div><button type="button" data-testid="btn-lab-reopen-intent-source" disabled={assetBusy||!onOpenIntentSource} className="pf-sec-btn px-2 py-1" onClick={()=>onOpenIntentSource?.(sweepSource.evidenceJson)}>打开源条件（须重新确认及复算）</button></div>}
                  <div className="pf-sec-mono text-xs font-medium" style={{ color: 'var(--pf-ref-emerald)' }}>
                    仿真生成 · {sweepResult.modelId} v{sweepResult.modelVersion} · {sweepResult.points.length} 组串行求值 · {sweepResult.durationMs.toFixed(1)} ms
                  </div>
                  <div className="text-xs" style={{ color: 'var(--pf-ref-text-secondary)' }}>请求 {sweepResult.requestedSteps} 步 / 每步 {sweepResult.dtSeconds.toPrecision(4)} s；静态解析点不推进时间。</div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" data-testid="btn-lab-export-sweep" onClick={()=>downloadExperiment(sweepResult,'physforge-sweep.json')}
                      className="pf-sec-btn px-3 py-1.5 text-xs">导出扫描证据 JSON（不含来源封套）</button>
                    <button type="button" data-testid="btn-lab-save-sweep" disabled={assetBusy}
                      onClick={()=>void saveAsset(sweepResult,sweepResult.modelId+' · '+sweepResult.paramKey+' 参数扫描')}
                      className="pf-sec-btn px-3 py-1.5 text-xs">保存实验快照</button>
                    <button type="button" data-testid="btn-lab-report-sweep" onClick={()=>downloadReport(sweepResult,assetTitle.trim()||'参数扫描实验报告')}
                      className="pf-sec-btn px-3 py-1.5 text-xs">导出可打印报告 HTML</button>
                  </div>
                  <div className="pf-sec-card pf-sec-mono max-h-60 overflow-auto text-xs">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b pf-sec-divider" style={{ background: 'rgba(30, 29, 35, 0.55)' }}>
                          <th className="p-2">{sweepResult.paramKey} ({sweepResult.paramUnit??'单位未知'})</th>
                          <th className="p-2">实际演化时间 (s)</th>
                          <th className="p-2">事件数</th>
                          <th className="p-2">末态观测摘要</th>
                        </tr>
                      </thead>
                      <tbody>
                        {sweepResult.points.map((pt, i) => (
                          <tr key={i} className="border-b pf-sec-divider">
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
