import {useEffect,useRef,useState} from 'react';
import {compileModelIntent,exampleIntent,INTENT_TEMPLATES,intentKinds,parseStructuredIntentText,reviewIntentProposal,
  compareIntentReplay,exportIntentEvidence,readIntentEvidence,MAX_INTENT_EVIDENCE_BYTES,
  type ImportedIntentEvidence,type IntentKind,type IntentProposal,type IntentVerificationResult,type ModelIntent} from '@physforge/ai-copilot';
import type {SceneDSL} from '@physforge/sim-sdk';
import {verifyIntentInWorker} from '../workers/aiAuditTask.js';
import {createIntentEvidenceDocument,type IntentEvidenceDocumentV1} from '@physforge/workspace-vault';
import {buildIntentLessonDraft} from '../lessons/intentLessonDraft.js';
import {sharedVaultStore} from '../lessons/workspaceVault.js';

type Draft=Record<string,{value:string;unit:string}>;
interface Props{
  prompt:string;busy:boolean;online:boolean;initialEvidenceText?:string|null;
  beginTask:()=>AbortController;endTask:(c:AbortController)=>void;
  extractOnline:(prompt:string,signal:AbortSignal)=>Promise<IntentProposal>;
  onApply:(scene:SceneDSL)=>void;
  onOpenAnalysis:(scene:SceneDSL,modelVersion:string,source:IntentEvidenceDocumentV1)=>Promise<void>;
}
export function ControlledIntentPanel({prompt,busy,online,initialEvidenceText,beginTask,endTask,extractOnline,onApply,onOpenAnalysis}:Props){
  const [kind,setKind]=useState<IntentKind|''>('');
  const [draft,setDraft]=useState<Draft>({});
  const [confirmed,setConfirmed]=useState(false);
  const [source,setSource]=useState('手动填写');
  const [unresolved,setUnresolved]=useState<readonly string[]>([]);
  const [error,setError]=useState('');
  const [ambiguity,setAmbiguity]=useState<Extract<IntentProposal,{status:'ambiguous'}>|null>(null);
  const [rejected,setRejected]=useState(false);
  const [result,setResult]=useState<IntentVerificationResult|null>(null);
  const [replay,setReplay]=useState<ImportedIntentEvidence|null>(null);
  const [replayMatched,setReplayMatched]=useState(false);
  const [savedNotice,setSavedNotice]=useState('');
  const [lessonNotice,setLessonNotice]=useState('');
  const savedEvidence=useRef<IntentEvidenceDocumentV1|undefined>(undefined);
  const [saving,setSaving]=useState(false);
  const saveLock=useRef(false);
  const task=useRef<AbortController|null>(null);
  const revision=useRef(0);
  const clear=()=>{revision.current++;setConfirmed(false);setResult(null);setError('');setReplay(null);setReplayMatched(false);setAmbiguity(null);setRejected(false);setSavedNotice('');setLessonNotice('');savedEvidence.current=undefined;};
  useEffect(()=>{
    clear();setKind('');setDraft({});setUnresolved([]);setSource('手动填写');
  },[prompt]);
  useEffect(()=>{
    if(!initialEvidenceText)return;
    clear();setKind('');setDraft({});setUnresolved([]);setSource('Vault 历史证据');
    try{restoreEvidence(readIntentEvidence(initialEvidenceText));}catch(err){setError(err instanceof Error?err.message:'证据无法读取。');}
  },[initialEvidenceText]);
  useEffect(()=>()=>{revision.current++;task.current?.abort();},[]);
  function restoreEvidence(evidence:ImportedIntentEvidence){
    setReplay(evidence);setKind(evidence.intent.kind);
    setDraft(Object.fromEntries(Object.entries(evidence.intent.quantities).map(([key,q])=>[key,{value:String(q.value),unit:q.unit}])));
  }
  const template=kind?INTENT_TEMPLATES[kind]:null;
  const setTemplate=(next:IntentKind|'')=>{
    clear();setKind(next);setDraft(next?Object.fromEntries(INTENT_TEMPLATES[next].fields.map(f=>[f.key,{value:'',unit:f.unit}])):{});
    setUnresolved([]);setSource('手动填写');
  };
  const loadExample=()=>{
    if(!kind)return;
    clear();
    setDraft(Object.fromEntries(Object.entries(exampleIntent(kind).quantities).map(([key,q])=>[key,{value:String(q.value),unit:q.unit}])));
    setSource('内置教学示例（非题干提取）');setUnresolved([]);
  };
  const edit=(key:string,patch:Partial<Draft[string]>)=>{
    clear();setSource('已手动编辑');setDraft(previous=>({...previous,[key]:{...previous[key]!,...patch}}));
  };
  const run=async<T,>(action:(signal:AbortSignal)=>Promise<T>,accept:(value:T)=>void)=>{
    setError('');setResult(null);setReplayMatched(false);setSavedNotice('');setLessonNotice('');savedEvidence.current=undefined;
    const rev=++revision.current;
    let controller:AbortController|undefined;
    try{
      controller=beginTask();task.current=controller;
      const value=await action(controller.signal);
      if(!controller.signal.aborted&&rev===revision.current)accept(value);
    }catch(err){
      if(rev===revision.current)setError(controller?.signal.aborted?'任务已取消。':err instanceof Error?err.message:'操作失败。');
    }finally{
      if(controller){if(task.current===controller)task.current=null;endTask(controller);}
    }
  };
  const extract=()=>{
    clear();setKind('');setDraft({});setUnresolved([]);setSource(online?'在线 AI 候选':'离线精确提取');
    void run(async signal=>online?extractOnline(prompt,signal):parseStructuredIntentText(prompt),proposal=>{
      if(proposal.status==='unsupported'){setError(proposal.reason);return;}
      if(proposal.status==='ambiguous'){setAmbiguity(proposal);return;}
      setKind(proposal.kind);setUnresolved(reviewIntentProposal(proposal));
      const fields=INTENT_TEMPLATES[proposal.kind].fields;
      setDraft(Object.fromEntries(fields.map(f=>{
        const q=proposal.quantities[f.key];return [f.key,{value:q?String(q.value):'',unit:q?.unit??f.unit}];
      })));
    });
  };
  const rejectDraft=()=>{clear();setKind('');setDraft({});setUnresolved([]);setSource('手动填写');setRejected(true);};
  const importEvidence=(file:File)=>{
    clear();setKind('');setDraft({});setUnresolved([]);setSource('导入历史证据');
    void run(async()=>{
      if(file.size>MAX_INTENT_EVIDENCE_BYTES)throw Error('证据文件超过 256 KiB。');
      return readIntentEvidence(await file.text());
    },restoreEvidence);
  };
  const verify=()=>{
    setError('');setResult(null);
    try{
      if(!kind||!confirmed)throw Error('必须先确认物理条件。');
      const quantities=Object.fromEntries(INTENT_TEMPLATES[kind].fields.map(f=>{
        const q=draft[f.key];
        if(!q||!q.value.trim())throw Error('缺少必要条件：'+f.label);
        if(!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(q.value.trim()))throw Error('请输入明确数值：'+f.label);
        return [f.key,{value:Number(q.value),unit:q.unit.trim()}];
      }));
      const intent:ModelIntent={schemaVersion:'1.0',kind,quantities,confirmed:true};
      compileModelIntent(intent);
      void run(signal=>verifyIntentInWorker(intent,signal),fresh=>{
        if(replay){
          const comparison=compareIntentReplay(replay,fresh);
          if(!comparison.matched){setConfirmed(false);setError(comparison.reason);return;}
          setReplayMatched(true);
        }
        setResult(fresh);
      });
    }catch(err){setConfirmed(false);setError(err instanceof Error?err.message:'条件不完整。');}
  };
  const saveEvidence=async()=>{
    if(!confirmed||!result||result.status!=='verified'||!result.compiled||!result.scene||saveLock.current||busy||savedNotice)return;
    saveLock.current=true;setSaving(true);setError('');
    const rev=revision.current;
    // A save is an explicit local transaction; unlike an AI request, once
    // submitted it is not cancelled by closing the drawer.
    try{
      const evidenceJson=exportIntentEvidence(result);
      const doc=await createIntentEvidenceDocument({id:crypto.randomUUID(),title:INTENT_TEMPLATES[result.compiled.intent.kind].title+' · AI 验证证据',
        createdAt:new Date().toISOString()},evidenceJson,readIntentEvidence);
      const saved=await sharedVaultStore.saveIntentEvidence(doc);
      const opened=await sharedVaultStore.openIntentEvidence(doc.id);
      if(!opened||opened.document.evidenceSha256!==doc.evidenceSha256||opened.persistence!==saved.persistence)throw Error('保存后回读不一致，不能确认持久化。');
      if(rev===revision.current){savedEvidence.current=doc;setSavedNotice(saved.persistence==='indexeddb'?'已保存至 Vault，并已回读；再次打开须重新确认和复算。':'仅保存于会话内存；刷新前请导出 JSON 或 ZIP。');}
    }catch(err){if(rev===revision.current)setError(err instanceof Error?err.message:'证据保存失败。');}
    finally{saveLock.current=false;setSaving(false);}
  };
  const saveLesson=async()=>{
    if(!confirmed||!result||result.status!=='verified'||saveLock.current||busy||lessonNotice)return;
    saveLock.current=true;setSaving(true);setError('');
    const rev=revision.current;
    try{
      const pair=await buildIntentLessonDraft(result,{lessonId:crypto.randomUUID(),segmentId:crypto.randomUUID(),evidenceId:crypto.randomUUID(),createdAt:new Date().toISOString()},savedEvidence.current);
      const saved=await sharedVaultStore.saveIntentLessonPair(pair.lesson,pair.evidence);
      const [lesson,opened]=await Promise.all([sharedVaultStore.readLesson(pair.lesson.id),sharedVaultStore.openIntentEvidence(pair.evidence.id)]);
      if(!lesson||JSON.stringify(lesson)!==JSON.stringify(saved.lesson)||!opened||opened.document.evidenceSha256!==pair.evidence.evidenceSha256||opened.persistence!==saved.persistence)
        throw Error('课件与证据回读不一致。');
      if(rev===revision.current){
        savedEvidence.current=pair.evidence;
        setSavedNotice(saved.persistence==='indexeddb'?'已保存至 Vault，并已回读；再次打开须重新确认和复算。':'仅保存于会话内存；刷新前请导出 JSON 或 ZIP。');
        setLessonNotice((saved.persistence==='indexeddb'?'已创建独立课件草稿与源证据并回读':'仅在会话内存创建草稿与证据，刷新前请导出')+'；Ctrl+K 搜索「AI 来源课件草稿」。后续编辑不继承验证状态。');
      }
    }catch(err){if(rev===revision.current)setError(err instanceof Error?err.message:'课件创建失败。');}
    finally{saveLock.current=false;setSaving(false);}
  };
  const openAnalysis=async()=>{
    if(!confirmed||!result||result.status!=='verified'||!result.scene||!result.modelVersion||saveLock.current||busy)return;
    saveLock.current=true;setSaving(true);setError('');
    const rev=revision.current;
    try{
      const source=savedEvidence.current??await createIntentEvidenceDocument({id:crypto.randomUUID(),title:INTENT_TEMPLATES[result.compiled!.intent.kind].title+' · AI 验证证据',createdAt:new Date().toISOString()},exportIntentEvidence(result),readIntentEvidence);
      if(rev!==revision.current)return;
      await onOpenAnalysis(structuredClone(result.scene),result.modelVersion,source);
    }
    catch(err){if(rev===revision.current)setError(err instanceof Error?err.message:'实验分析未打开。');}
    finally{saveLock.current=false;setSaving(false);}
  };
  const downloadEvidence=()=>{
    if(!result||result.status!=='verified'||!result.compiled||!result.scene)return;
    // The record contains the confirmed input and actual solver evidence only.
    // Prompt text, API config and raw provider output never enter the file.
    let content:string;
    try{content=exportIntentEvidence(result);}catch(err){setError(err instanceof Error?err.message:'导出失败。');return;}
    const url=URL.createObjectURL(new Blob([content],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='physforge-verified-intent.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  return <section data-testid="controlled-intent-panel" className="pf-sec-card min-w-0 p-3 space-y-3 text-xs break-words">
    <div className="font-semibold text-sm">受控建模 · 独立物理验证</div>
    <p style={{ color: 'var(--pf-ref-text-secondary)' }}>仅支持下列明确物理条件。AI 只能提取候选，必须由你核对；本地独立公式和实际时刻/事件校验不由 AI 决定。不能保证自由题干的完整语义。</p>
    <button type="button" data-testid="btn-extract-intent" disabled={busy||saving||!prompt.trim()} onClick={extract}
      className="pf-sec-btn px-3 py-2">{online?'在线提取候选条件（1 次 API 请求）':'离线提取明确格式条件'}</button>
    <label className="flex flex-col gap-1">导入历史验证证据 JSON（仅恢复待确认条件）
      <input data-testid="intent-evidence-import" type="file" accept=".json,application/json" disabled={busy||saving}
        onChange={e=>{const file=e.currentTarget.files?.[0];e.currentTarget.value='';if(file)importEvidence(file);}}
        className="pf-sec-input max-w-full min-w-0 p-1.5"/>
    </label>
    {replay&&<div data-testid="intent-replay-state" className="pf-sec-recessed p-2 space-y-1">
      <div>{replayMatched?'历史证据重放一致（不证明文件来源）':'历史记录未被信任：须确认条件并重新运行独立验证。'}</div>
      <button type="button" data-testid="btn-discard-intent-replay" disabled={busy||saving} onClick={()=>{clear();setSource('历史条件转为手动草稿');}}
        className="pf-sec-btn px-2 py-1">放弃历史比对，保留条件</button>
    </div>}
    <details style={{ color: 'var(--pf-ref-text-muted)' }}><summary className="cursor-pointer">离线逐行格式示例</summary><pre className="pf-sec-mono whitespace-pre-wrap">{'kind=horizontal-conveyor\nmassBlock=2 kg\nmuBlockCarrier=0.25 1\nbeltVelocity=4 m/s\nblockInitialV=0 m/s\ntime=250 ms'}</pre></details>
    {ambiguity&&<div data-testid="intent-ambiguity" className="pf-sec-recessed p-2 space-y-2 break-words">
      <div className="font-semibold" style={{ color: 'var(--pf-ref-amber)' }}>存在多个可能模板，尚未选择</div><div>{ambiguity.reason}</div>
      {ambiguity.options.map(o=><div key={o.kind}><button type="button" data-testid={'intent-option-'+o.kind} disabled={busy||saving} className="pf-sec-btn px-2 py-1 text-left" onClick={()=>{setTemplate(o.kind);setSource('用户选择候选模板（空草稿）');}}>{INTENT_TEMPLATES[o.kind].title}</button><div style={{ color: 'var(--pf-ref-text-muted)' }}>{o.reason}</div></div>)}
      <div>选择只会打开空白草稿；须自行核对物理量和模型假设。</div>
    </div>}
    {(template||ambiguity)&&<button type="button" data-testid="btn-reject-intent" disabled={busy||saving} onClick={rejectDraft} className="pf-sec-btn px-2 py-1">拒绝候选 / 清空条件</button>}
    {rejected&&<div data-testid="intent-rejected" role="status" style={{ color: 'var(--pf-ref-text-muted)' }}>已拒绝，未保留候选条件或验证结果。</div>}
    <label className="flex flex-col gap-1">验证模板
      <select data-testid="intent-kind" value={kind} disabled={busy||saving} onChange={e=>setTemplate(e.target.value as IntentKind|'')}
        className="pf-sec-select min-w-0 max-w-full p-2">
        <option value="">选择受控模型（无默认猜测）</option>
        {intentKinds.map(k=><option key={k} value={k}>{INTENT_TEMPLATES[k].title}</option>)}
      </select>
    </label>
    {template&&<><div className="flex flex-wrap justify-between items-center gap-2"><span data-testid="intent-source">{source} · {confirmed?'用户已确认条件':'待用户确认'}</span>
      <button type="button" data-testid="btn-intent-example" disabled={busy||saving} onClick={loadExample} className="pf-sec-btn px-2 py-1">载入示例</button></div>
      <div className="pf-sec-recessed p-2 space-y-1" data-testid="intent-assumptions">{template.assumptions.map(t=><div key={t}>{t}</div>)}</div>
      <div className="grid gap-2">{template.fields.map(f=><label key={f.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_70px] items-center gap-2">
        <span>{f.label} <span style={{ color: 'var(--pf-ref-text-muted)' }}>({f.unit})</span></span>
        <input data-testid={'intent-value-'+f.key} value={draft[f.key]?.value??''} inputMode="decimal" disabled={busy||saving}
          onChange={e=>edit(f.key,{value:e.target.value})} placeholder="必填" className="pf-sec-input pf-sec-mono min-w-0 p-1.5"/>
        <input data-testid={'intent-unit-'+f.key} aria-label={f.label+'单位'} value={draft[f.key]?.unit??f.unit} disabled={busy||saving}
          onChange={e=>edit(f.key,{unit:e.target.value})} className="pf-sec-input pf-sec-mono min-w-0 p-1.5"/>
      </label>)}</div>
      {unresolved.length>0&&<div data-testid="intent-unresolved" className="pf-sec-badge-amber rounded-[8px] p-2">{confirmed?'提取时记录的问题（用户声明已处理）：':'提取时发现的问题（须核对和解决）：'}{unresolved.map((x,i)=><div key={i}>{x}</div>)}</div>}
      <label className="flex items-start gap-2"><input data-testid="intent-confirmed" type="checkbox" checked={confirmed} disabled={busy||saving}
        onChange={e=>{revision.current++;setConfirmed(e.target.checked);setResult(null);setError('');setReplayMatched(false);setSavedNotice('');setLessonNotice('');savedEvidence.current=undefined;}}/>
        <span>我已核对全部数值、原始单位和模型假设，已解决缺项或矛盾。不是由 AI 代为确认。</span></label>
      <button type="button" data-testid="btn-verify-intent" disabled={busy||saving||!confirmed} onClick={verify} className="pf-sec-btn-primary px-3 py-2">独立物理验证</button>
    </>}
    {error&&<div role="alert" data-testid="intent-error" className="break-words font-medium" style={{ color: 'var(--pf-ref-coral)' }}>{error}</div>}
    {result&&<div data-testid="intent-verification-result" data-verification-status={result.status} className="pf-sec-recessed space-y-2 p-2.5">
      <div className="font-semibold" style={{ color: result.status==='verified' ? 'var(--pf-ref-emerald)' : 'var(--pf-ref-coral)' }}>
        {result.status==='verified'?'已确认条件的独立校验通过':'独立校验未通过'}</div>
      <div className="pf-sec-mono">模型 {result.scene?.modelId??'未选定'} v{result.modelVersion??'未知'} · 实际演化 {result.actualTimeSeconds.toPrecision(7)} s · {result.steps} 步</div>
      {result.compiled?.verification.target.kind==='initial'&&<div data-testid="intent-initial-target">初态观测：直接计算已确认条件，不推进仿真时钟。</div>}
      {result.event&&<div data-testid="intent-event" className="pf-sec-mono">目标事件 {result.event.label} · t={result.event.time.toPrecision(7)} s</div>}
      {result.compiled?.verification.target.kind==='event'&&result.compiled.verification.target.expectedEventTimeSeconds!==undefined&&<div data-testid="intent-event-reference" className="pf-sec-mono">独立事件时刻参考：{result.compiled.verification.target.expectedEventTimeSeconds.toPrecision(7)} s · 容差 {result.compiled.verification.target.eventTimeToleranceSeconds?.toExponential(2)} s</div>}
      <div className="overflow-x-auto"><table className="pf-sec-mono w-full text-left" data-testid="intent-checks"><thead><tr className="border-b pf-sec-divider"><th>物理量</th><th>独立参考</th><th>引擎实算</th><th>单位</th><th>容差</th></tr></thead>
        <tbody>{result.checks.map(c=><tr key={c.observable} style={c.passed ? undefined : { color: 'var(--pf-ref-coral)' }}><td>{c.observable}</td>
          <td>{c.expected===null?'未定义':c.expected.toPrecision(8)}</td><td>{c.actual===null?'未定义':c.actual.toPrecision(8)}</td><td>{c.unit}</td><td>{c.tolerance.toExponential(2)}</td></tr>)}</tbody>
      </table></div>
      {result.checks.map(c=><div key={c.observable}>{c.observable}：{c.formula}</div>)}
      {result.invariants.length>0&&<div>引擎守恒律：{result.invariants.filter(i=>i.passed).length}/{result.invariants.length} 通过</div>}
      {result.errors.map((e,i)=><div key={i} style={{ color: 'var(--pf-ref-coral)' }}>{e}</div>)}
      {result.scene&&<details><summary>实际场景与未参与独立条件的引擎默认值</summary><pre className="pf-sec-mono whitespace-pre-wrap break-all">{JSON.stringify({scene:result.scene,defaults:result.defaults},null,2)}</pre></details>}
      <button type="button" data-testid="btn-apply-verified-intent" disabled={busy||saving||!confirmed||result.status!=='verified'||!result.scene}
        onClick={()=>{if(result.status==='verified'&&result.scene&&confirmed)onApply(result.scene);}}
        className="pf-sec-btn-cyan px-3 py-2">载入已验证场景初态</button>
      {result.status==='verified'&&<button type="button" data-testid="btn-export-verified-intent" disabled={busy||saving}
        onClick={downloadEvidence} className="pf-sec-btn px-3 py-2 mt-1">导出独立验证证据 JSON</button>}
      {result.status==='verified'&&<button type="button" data-testid="btn-save-intent-vault" disabled={busy||saving||!confirmed||!!savedNotice}
        onClick={()=>void saveEvidence()} className="pf-sec-btn px-3 py-2 mt-1">{saving?'正在写入并回读…':'收藏当前验证证据至 Vault'}</button>}
      {result.status==='verified'&&<div className="flex flex-wrap gap-2">
        <button type="button" data-testid="btn-intent-create-lesson" disabled={busy||saving||!confirmed||!!lessonNotice} onClick={()=>void saveLesson()} className="pf-sec-btn px-3 py-2">创建独立课件草稿及源证据</button>
        <button type="button" data-testid="btn-intent-open-analysis" disabled={busy||saving||!confirmed} onClick={()=>void openAnalysis()} className="pf-sec-btn px-3 py-2">载入初态并打开实验扫描</button>
      </div>}
      {lessonNotice&&<div data-testid="intent-lesson-saved" role="status">{lessonNotice}</div>}
      {savedNotice&&<div data-testid="intent-vault-saved" role="status" className="opacity-90">{savedNotice}</div>}
      <div className="opacity-80">载入的是场景初态，并非验证结束时刻。通过仅针对上表所列条件、目标和参考值；导出记录不包含题干或 API 密钥，不等于题意认证。</div>
    </div>}
  </section>;
}
