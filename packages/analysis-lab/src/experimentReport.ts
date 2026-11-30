import { csvSourceLabel, type CsvExperimentRecord } from './experimentData.js';
import type { ParameterSweepResult } from './sweepRunner.js';
import type { SpectrumEvidence } from './spectrumEvidence.js';

export type ExperimentReportEvidence=CsvExperimentRecord|ParameterSweepResult|SpectrumEvidence;
export interface ResidualSummary {
  readonly count:number;
  readonly mean:number;
  readonly maxAbsolute:number;
  readonly worstRecord:number|null;
  readonly rmse:number;
}
export function summarizeResiduals(record:CsvExperimentRecord):ResidualSummary{
  const samples=record.fit.samples;
  if(!samples.length)throw new Error('Residual summary requires fitted samples.');
  let mean=0,maxAbsolute=-1,worstRecord:number|null=null;
  for(const s of samples){
    if(!Number.isFinite(s.residual))throw new Error('Invalid residual.');
    mean+=s.residual/samples.length;
    if(Math.abs(s.residual)>maxAbsolute){maxAbsolute=Math.abs(s.residual);worstRecord=s.record;}
  }
  if(!Number.isFinite(mean))throw new Error('Residual mean overflow.');
  return {count:samples.length,mean,maxAbsolute,worstRecord,rmse:record.fit.rmse};
}

function escapeHtml(value:unknown):string {
  return String(value??'未知').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
}
function fmt(value:number|null):string{return value===null?'未定义':value.toPrecision(8);}
function rows(values:readonly (readonly unknown[])[]):string{
  return values.map(row=>'<tr>'+row.map(value=>'<td>'+escapeHtml(value)+'</td>').join('')+'</tr>').join('');
}
function table(headers:readonly string[],values:readonly (readonly unknown[])[]):string{
  return '<table><thead><tr>'+headers.map(h=>'<th>'+escapeHtml(h)+'</th>').join('')+'</tr></thead><tbody>'+rows(values)+'</tbody></table>';
}
const configurationLabel=(value:SpectrumEvidence['input']['configuration'])=>
  value==='constant-at-samples'?'采样点参数一致（不保证采样间隔内无改变）':value==='varied-at-samples'?'采样点参数曾变化':'采样配置未知';

/** Self-contained printable report. No external resources or executable script.
 * The entire evidence JSON is included as escaped text, not truncated; the
 * separately exported JSON can be reopened for actual recomputation. */
export function buildExperimentReport(evidence:ExperimentReportEvidence,options:{title:string;exportedAt:string}):string{
  let body='';
  if('kind' in evidence&&evidence.kind==='csv-fit'){
    const fit=evidence.fit,summary=summarizeResiduals(evidence);
    body='<h2>来源与方法</h2>'+table(['项目','记录'],[
      ['来源',csvSourceLabel(evidence.source)],['数据格式',evidence.detectedDialect],
      ['X / Y',evidence.selection.x.header+' / '+evidence.selection.y.header],
      ['源单位',String(evidence.selection.x.unit??'未知')+' / '+String(evidence.selection.y.unit??'未知')],
      ['拟合模型 / 算法',fit.kind+' / '+fit.algorithmVersion],
      ['原始记录 / 有效记录 / 排除',evidence.rawRowCount+' / '+summary.count+' / '+evidence.excludedRecords.length],
      ['拟合式（文本）',fit.formulaLatex],['R²',fmt(fit.rSquared)],['RMSE',fmt(fit.rmse)],
      ['残差均值',fmt(summary.mean)],['最大绝对残差及原记录',fmt(summary.maxAbsolute)+' / '+summary.worstRecord]
    ])+'<h2>拟合参数</h2>'+table(['参数','值','源单位'],fit.params.map((v,i)=>[fit.paramLabels[i],fmt(v),fit.parameterUnits[i]??'未知']))+
      (fit.linearStandardErrors?'<p>OLS 条件标准误（独立同方差残差假设，非仪器不确定度）：斜率 '+escapeHtml(fmt(fit.linearStandardErrors.slope))+'；截距 '+escapeHtml(fmt(fit.linearStandardErrors.intercept))+'；自由度 '+fit.linearStandardErrors.residualDegreesOfFreedom+'。</p>':'<p>未提供参数标准误；不能据此推定仪器误差、参数置信区间或测量真实性。</p>')+
      '<h2>样本与残差（前 100 条）</h2>'+table(['原始记录','X','Y','预测 Y','残差 Y−预测'],fit.samples.slice(0,100).map(s=>[s.record,fmt(s.x),fmt(s.y),fmt(s.predicted),fmt(s.residual)]))+
      '<p>完整样本、排除记录、异常单元格和原始 CSV 见下方证据 JSON。保留源单位，未自动换算。</p>';
  }else if('kind' in evidence&&evidence.kind==='fft-spectrum'){
    const s=evidence.spectrum,input=evidence.input;
    body='<h2>来源与频谱设置</h2>'+table(['项目','记录'],[
      ['来源','仿真保留的时间序列（非仪器实测）'],['模型/版本',input.modelId+' / '+input.modelVersion],
      ['信号通道/单位',input.channel+' / '+(input.unit??'未知')],['参数记录',configurationLabel(input.configuration)],
      ['参数记录段数',input.parameterRuns.length],
      ['算法',evidence.algorithmVersion],['样本数 / FFT 长度',s.sampleCount+' / '+s.binCount],
      ['实际起止时刻 (s)',fmt(input.samples[0]!.t)+' / '+fmt(input.samples.at(-1)!.t)],
      ['时间跨度 (s)',fmt(s.durationSeconds)],['采样间隔 (s)',fmt(s.dtSeconds)],
      ['采样率 / Nyquist (Hz)',fmt(s.sampleRate)+' / '+fmt(s.nyquistHz)],
      ['频点间隔 / 1/(NΔt) (Hz)',fmt(s.binSpacingHz)+' / '+fmt(s.rayleighHz)],
      ['等效噪声带宽 (Hz)',fmt(s.equivalentNoiseBandwidthHz)],['窗函数 / 相干增益',s.window+' / '+fmt(s.coherentGain)],
      ['去均值 / 移除量',String(s.removeDc)+' / '+fmt(s.removedMean)],
      ['实际最大采样间隔偏差 / 容差',fmt(evidence.maxRelativeIntervalDeviation*100)+'% / '+fmt(evidence.allowedRelativeIntervalDeviation*100)+'%']
    ])+'<h2>主要非直流峰</h2>'+table(['估计频率 (Hz)','频点幅值（源单位）','频点编号'],s.peaks.map(p=>[fmt(p.frequency),fmt(p.magnitude),p.binIndex]))+
      '<h2>实际采样参数（前 20 段）</h2>'+table(['起始样本索引（从0）','实际参数'],input.parameterRuns.slice(0,20).map(run=>[run.startIndex,JSON.stringify(run.params)]))+
      '<p>完整参数记录及采样序列见证据 JSON。单边正弦幅值（非 RMS、非功率谱密度）。直流与 Nyquist 不倍增。零填充缩小频点间隔，不提高真实分辨能力；峰值插值不是独立频率测量。不重采样；仅分析保存的序列，不重演原仿真过程。</p>';
  }else{
    const s=evidence as ParameterSweepResult;
    body='<h2>仿真扫描设置</h2>'+table(['项目','记录'],[
      ['来源','仿真生成（非实测）'],['模型/版本',s.modelId+' / '+s.modelVersion],
      ['扫描参数/单位',s.paramKey+' / '+(s.paramUnit??'未知')],['请求步数/时间步 (s)',s.requestedSteps+' / '+fmt(s.dtSeconds)],
      ['扫描点数',s.points.length],['基准参数',JSON.stringify(s.baseParams)]
    ])+'<h2>实际扫描结果</h2>'+table(['参数值','完成步数','实际演化 (s)','终止','事件数','末态观测（保留单位）'],s.points.map(p=>[
      fmt(p.paramValue),p.completedSteps,p.timeSemantics==='static-analytic'?'静态':fmt(p.finalTime),String(p.halted),p.eventCount,
      Object.entries(p.finalObservables).map(([k,v])=>k+'='+fmt(v)+' '+(p.observableUnits[k]??'单位未知')).join('; ')
    ]))+'<p>静态解析点不推进时间；结果只对本模型版本和实际配置有效。不是独立物理证明。复算时不比较运行耗时。</p>';
  }
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>'+
    escapeHtml(options.title)+'</title><style>body{font:15px/1.6 system-ui,sans-serif;color:#172033;max-width:1000px;margin:32px auto;padding:0 20px}h1,h2{line-height:1.25}h2{margin-top:2rem;border-bottom:1px solid #b7c3d1;padding-bottom:.4rem}table{border-collapse:collapse;width:100%;font-size:13px;margin:12px 0}td,th{border:1px solid #c6d0dd;text-align:left;padding:6px 8px;overflow-wrap:anywhere}th{background:#eaf0f7}pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:11px;background:#f2f5f8;padding:12px}small{color:#516173}@media print{body{margin:0;padding:0}tr{break-inside:avoid}pre{background:none}}</style></head><body><h1>'+
    escapeHtml(options.title)+'</h1><small>PhysForge 实验报告 · report-1 · '+escapeHtml(options.exportedAt)+'</small>'+body+
    '<h2>完整原始输入及派生证据 JSON</h2><p>复制此 JSON 或使用同一结果的独立 JSON 下载，在实验室重新打开并复算。报告是可打印记录，不是认证证书；请检查物理模型适用条件和数据来源。</p><pre id="evidence-json">'+escapeHtml(JSON.stringify(evidence,null,2))+'</pre></body></html>';
}
