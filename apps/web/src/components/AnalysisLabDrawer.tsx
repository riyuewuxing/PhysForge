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
  readonly onClose: () => void;
}

type LabTab = 'phase' | 'csv' | 'fft' | 'sweep';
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
  onClose
}) => {
  const [tab, setTab] = useState<LabTab>('phase');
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
  const sweepTask = useMemo(()=>new SweepTaskController(
    ()=>new Worker(new URL('../workers/sweep.worker.ts',import.meta.url),{type:'module'}),setSweepState),[]);
  useEffect(()=>()=>sweepTask.dispose(),[sweepTask]);
  // An open drawer must not publish a previous model's result into a new context.
  const sweepContext=JSON.stringify([plugin.meta.id,params]);
  useEffect(()=>{sweepTask.reset();},[sweepTask,sweepContext]);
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
    sweepTask.start(plugin.meta.id,{paramKey:key,values,baseParams:{...params},steps:sweepSimSteps,dt:1/120});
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
              { id: 'sweep', label: 'Web Worker 多参数扫描' }
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              data-testid={`tab-lab-${t.id}`}
              onClick={() => setTab(t.id)}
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
                    <button type="button" data-testid="btn-lab-export-csv-fit" onClick={()=>downloadExperiment(csvFit.record,'physforge-csv-fit.json')}
                      className="rounded-lg border px-3 py-1.5 cursor-pointer">导出原始数据与拟合证据 JSON</button>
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
                  <span>扫描参数:</span>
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
                  disabled={sweepBusy||!validSweep}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold cursor-pointer disabled:opacity-50"
                >
                  <Play className="w-4 h-4" />
                  <span>{sweepBusy ? 'Worker 计算中...' : '后台执行参数扫描'}</span>
                </button>
                <button type="button" data-testid="btn-lab-sweep-cancel" disabled={!sweepBusy} onClick={()=>sweepTask.cancel()}
                  className="rounded-lg border px-3 py-1.5 cursor-pointer disabled:opacity-50">取消扫描</button>
              </div>
              <div data-testid="lab-sweep-status" className="text-xs text-slate-400" role="status">{sweepState.status==='running'?'Worker 串行求值中':sweepState.status==='cancelled'?'已取消，未保存部分结果':sweepState.status==='success'?'扫描完成':sweepState.status==='error'?'扫描失败':'尚未运行'}</div>
              {!validSweep&&<div className="text-xs text-amber-300">请选择有效参数及整数点数 3–25、步数 30–1200。</div>}
              {sweepError && <div role="alert" data-testid="lab-sweep-error" className="text-rose-400 text-sm">{sweepError}</div>}
              {sweepResult && (
                <div className="space-y-2" data-testid="lab-sweep-result">
                  <div className="text-xs text-emerald-300 font-mono">
                    仿真生成 · {sweepResult.modelId} v{sweepResult.modelVersion} · {sweepResult.points.length} 组串行求值 · {sweepResult.durationMs.toFixed(1)} ms
                  </div>
                  <div className="text-xs">请求 {sweepResult.requestedSteps} 步 / 每步 {sweepResult.dtSeconds.toPrecision(4)} s；静态解析点不推进时间。</div>
                  <button type="button" data-testid="btn-lab-export-sweep" onClick={()=>downloadExperiment(sweepResult,'physforge-sweep.json')}
                    className="rounded-lg border px-3 py-1.5 cursor-pointer text-xs">导出扫描证据 JSON</button>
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
