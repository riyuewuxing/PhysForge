import React, { useEffect, useRef, useState } from 'react';
import { Bot, CheckCircle2, Play, Sparkles, X } from 'lucide-react';
import type { ParamRecord,SceneDSL } from '@physforge/sim-sdk';
import type { IntentEvidenceDocumentV1 } from '@physforge/workspace-vault';
import {
  requestByokIntentProposal,
  runByokProviderCheck,type ProviderCheckReceipt,
  describeByokError,
  listByokModels,
  validateByokConfig,
  type ByokConfig,
  requestByokSceneCandidate,
  routePhysicsProblemPrompt,
  runGenerateThenRefine,
  synthesizeSceneFromPrompt,
  type RefineLoopResult
} from '@physforge/ai-copilot';

import { AiVaultPanel } from './AiVaultPanel.js';
import { ControlledIntentPanel } from './ControlledIntentPanel.js';
import { auditSceneInWorker } from '../workers/aiAuditTask.js';
import {
  getActiveAiConfig, setActiveAiConfig, isAiOnlineEnabled, setAiOnlineEnabled, lockAiVault
} from '../security/aiVaultSession.js';
import type { AiVaultProfile } from '../security/aiVault.js';

interface AiCopilotDrawerProps {
  initialEvidenceText?:string|null;
  onApplyScene: (modelId: string, presetId: string | undefined, params: ParamRecord) => void;
  onOpenAnalysis:(scene:SceneDSL,modelVersion:string,source:IntentEvidenceDocumentV1)=>Promise<void>;
  onClose: () => void;
}

const SAMPLE_PROMPTS = [
  '带电粒子射入有界圆形匀强磁场发生磁聚焦',
  '一束紫光照射钠阴极发生光电效应求遏止电压',
  '512格一维高斯波包量子势垒隧穿现象',
  '水平实心球滑滚转换与保龄球倒旋回滚'
] as const;

const BYOK_PROVIDERS = [
  { name: 'DeepSeek', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash' },
  { name: 'OpenAI', baseUrl: 'https://api.openai.com/v1', model: 'gpt-4o-mini' },
  { name: '硅基流动', baseUrl: 'https://api.siliconflow.cn/v1', model: 'deepseek-ai/DeepSeek-V4-Flash' },
  { name: 'Gemini', baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', model: 'gemini-4-hydrogen' }
] as const;


export const AiCopilotDrawer: React.FC<AiCopilotDrawerProps> = ({ onApplyScene, onClose, initialEvidenceText,onOpenAnalysis }) => {
  const [prompt, setPrompt] = useState<string>(initialEvidenceText?'':SAMPLE_PROMPTS[0]);
  const [useByok, setUseByok] = useState(() => isAiOnlineEnabled() && getActiveAiConfig() !== null);
  const [baseUrl, setBaseUrl] = useState(() => getActiveAiConfig()?.baseUrl ?? BYOK_PROVIDERS[0].baseUrl);
  const [apiKey, setApiKey] = useState(() => getActiveAiConfig()?.apiKey ?? '');
  const [modelName, setModelName] = useState(() => getActiveAiConfig()?.model ?? BYOK_PROVIDERS[0].model);
  const [saved, setSaved] = useState(() => getActiveAiConfig() !== null);
  const [models, setModels] = useState<string[]>([]);
  const activeRequest = useRef<AbortController | null>(null);
  useEffect(() => () => activeRequest.current?.abort(), []);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState<RefineLoopResult | null>(null);
  const [statusMsg, setStatusMsg] = useState<string>('');
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (result) resultRef.current?.scrollIntoView({ block: 'nearest' });
  }, [result]);

  const [probing, setProbing] = useState(false);
  const [vaultBusy, setVaultBusy] = useState(false);
  const [vaultLockRevision, setVaultLockRevision] = useState(0);
  const busy = running || probing || vaultBusy;
  const [probeMsg, setProbeMsg] = useState('');
  const [providerCheck,setProviderCheck]=useState<ProviderCheckReceipt|null>(null);
  useEffect(()=>{setProviderCheck(null);},[useByok,baseUrl,apiKey,modelName]);

  const invalidateResult=()=>{setResult(null);setStatusMsg('');};
  const beginTask=()=>{
    if(activeRequest.current)throw Error('已有任务正在执行。');
    const controller=new AbortController();
    activeRequest.current=controller;setRunning(true);invalidateResult();return controller;
  };
  const endTask=(controller:AbortController)=>{
    if(activeRequest.current===controller){activeRequest.current=null;setRunning(false);setProbing(false);}
  };
  const cancelTask=()=>{
    const active=activeRequest.current;activeRequest.current=null;active?.abort();
    setRunning(false);setProbing(false);setResult(null);setStatusMsg('任务已取消，不采用迟到结果。');
  };
  const clearKey = () => {
    setActiveAiConfig(null);
    setAiOnlineEnabled(false);
    setSaved(false);
    setApiKey('');
    setModels([]);
    setProbeMsg('');
    invalidateResult();
  };
  const clearAllKeys = (disableOnline = false) => {
    activeRequest.current?.abort();activeRequest.current=null;
    setRunning(false); setProbing(false);
    lockAiVault();
    clearKey();
    if (disableOnline) setUseByok(false);
    setVaultLockRevision(n => n + 1);
  };
  const activateVaultProfile = (profile: AiVaultProfile) => {
    const config = { baseUrl: profile.baseUrl, apiKey: profile.apiKey, model: profile.model };
    setActiveAiConfig(config);
    setAiOnlineEnabled(true);
    setBaseUrl(config.baseUrl); setApiKey(config.apiKey); setModelName(config.model);
    setUseByok(true); setSaved(true); setModels([]); setProbeMsg('');
    invalidateResult();
  };
  const config = { baseUrl, apiKey, model: modelName };
  const handleSave = () => {
    try {
      validateByokConfig(config);
      setActiveAiConfig({ baseUrl: baseUrl.trim(), apiKey: apiKey.trim(), model: modelName.trim() });
      setAiOnlineEnabled(true);
      setSaved(true);
      setProbeMsg('配置已保存至本页面内存；刷新或关闭网页后清除。');
    } catch (error) {
      setProbeMsg(describeByokError(error));
    }
  };
  const handleProbe = async () => {
    if(activeRequest.current)return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setProbing(true);
    setProbeMsg('');
    setModels([]);
    try {
      const ids = await listByokModels(config, 10_000, fetch, controller.signal);
      if (controller.signal.aborted) return;
      setModels(ids);
      setProbeMsg(ids.includes(modelName.trim())
        ? '模型目录可访问，所选模型在目录中；尚未验证生成能力。'
        : '模型目录可访问；所选名称未列出，请选择目录模型或确认服务商别名。');
    } catch (error) {
      if (!controller.signal.aborted) setProbeMsg(describeByokError(error));
    } finally {
      if (!controller.signal.aborted) setProbing(false);
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  };

  const handleProviderCheck=async()=>{
    if(!useByok||activeRequest.current)return;
    const controller=new AbortController();activeRequest.current=controller;
    setProbing(true);setProbeMsg('');setProviderCheck(null);
    try{
      const receipt=await runByokProviderCheck(config,controller.signal);
      if(activeRequest.current===controller&&!controller.signal.aborted)setProviderCheck(receipt);
    }catch(err){if(activeRequest.current===controller&&!controller.signal.aborted)setProbeMsg(describeByokError(err));}
    finally{endTask(controller);}
  };
  const downloadProviderCheck=()=>{
    if(!providerCheck||busy)return;
    const url=URL.createObjectURL(new Blob([JSON.stringify(providerCheck,null,2)],{type:'application/json'}));
    const a=document.createElement('a');a.href=url;a.download='physforge-provider-check.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),1000);
  };
  const handleRun = async () => {
    if(activeRequest.current)return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setRunning(true);
    setResult(null);
    setStatusMsg('');
    try {
      const route = routePhysicsProblemPrompt(prompt);
      if (useByok) {
        validateByokConfig(config);
        const res = await runGenerateThenRefine(
          (_round, feedback) => requestByokSceneCandidate(config, prompt, feedback, controller.signal),
          { maxRounds:3,signal:controller.signal,auditCandidate:candidate=>auditSceneInWorker(candidate,controller.signal) }
        );
        if (controller.signal.aborted) return;
        setResult(res);
        setStatusMsg(res.accepted ? `BYOK 第 ${res.attempts} 轮通过短程物理审计（仅演示候选，未验证题意）` : `BYOK ${res.attempts} 轮后仍未通过校验`);
      } else {
        const synth = await synthesizeSceneFromPrompt(prompt);
        const audit = await auditSceneInWorker(synth.scene,controller.signal);
        if (controller.signal.aborted) return;
        setResult({
          accepted: audit.passed,
          attempts: 1,
          finalScene: audit.scene,
          lastAudit: audit,
          history: [{ round: 1, errors: audit.errors }]
        });
        setStatusMsg(`本地三层路由 → ${route.matchedRule}，无头物理内核审计 ${audit.passed ? '通过' : '未通过'}（仅默认预设演示，未提取题干数值）`);
      }
    } catch (err) {
      if (!controller.signal.aborted) setStatusMsg(describeByokError(err));
    } finally {
      if (!controller.signal.aborted) setRunning(false);
      if (activeRequest.current === controller) activeRequest.current = null;
    }
  };

  return (
    <div
      data-testid="ai-copilot-drawer"
      className="fixed inset-0 z-50 flex items-center justify-end bg-slate-950/60"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl h-full border-l p-5 flex flex-col gap-4 min-w-0 overflow-x-hidden overflow-y-auto"
        style={{ backgroundColor: 'var(--pf-bg)', borderColor: 'var(--pf-border)', color: 'var(--pf-text)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--pf-border)' }}>
          <div className="flex items-center gap-2 font-bold text-base">
            <Bot className="w-5 h-5 text-sky-400" />
            <span>AI 逆向建模与物理防幻觉审计台</span>
          </div>
          <button
            type="button"
            data-testid="btn-close-ai-copilot"
            onClick={onClose}
            className="p-1.5 rounded-lg border cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold opacity-80">快捷物理题干样例：</div>
          <div className="flex flex-wrap gap-1.5">
            {SAMPLE_PROMPTS.map((sp) => (
              <button
                key={sp}
                type="button"
                disabled={busy}
                onClick={() => { setPrompt(sp); invalidateResult(); }}
                className="text-xs px-2.5 py-1 rounded-lg border cursor-pointer hover:opacity-90"
                style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}
              >
                {sp}
              </button>
            ))}
          </div>
          <textarea
            data-testid="ai-prompt-input"
            value={prompt}
            disabled={busy}
            onChange={(e) => { setPrompt(e.target.value); invalidateResult(); }}
            rows={3} maxLength={6000}
            className="w-full rounded-xl border p-3 text-sm"
            style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}
            placeholder="输入物理题干、实验描述或自定义 ODE 公式..."
          />
        </div>

        <AiVaultPanel busy={running || probing} onActivate={activateVaultProfile}
          onLock={() => clearAllKeys(true)} onBusy={setVaultBusy} lockRevision={vaultLockRevision} />
        <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: 'var(--pf-border)' }}>
          <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input data-testid="byok-enabled" type="checkbox" checked={useByok} disabled={busy} onChange={(e) => { setUseByok(e.target.checked); setAiOnlineEnabled(e.target.checked); setProbeMsg(''); invalidateResult(); }} />
            <span>启用可选 BYOK 外部大模型 API（Generate-then-Refine 3 轮自修正；默认离线规则引擎）</span>
          </label>
          {!useByok && saved && <div className="flex items-center justify-between gap-2 text-xs opacity-80"><span>在线模式已关闭；本页内存仍保留已保存的密钥。</span><button type="button" data-testid="btn-clear-offline-byok" onClick={() => clearAllKeys()} disabled={busy} className="rounded-lg border px-2 py-1" style={{ borderColor: 'var(--pf-border)' }}>清除密钥</button></div>}
          {useByok && (
            <div className="grid grid-cols-1 gap-2 pt-1 text-xs">
              <div className="flex flex-wrap gap-1.5">
                {BYOK_PROVIDERS.map((provider) => (
                  <button
                    key={provider.name}
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (baseUrl.trim().replace(/\/+$/, '') !== provider.baseUrl) clearKey();
                      setSaved(false);
                      setActiveAiConfig(null);
                      invalidateResult();
                      setBaseUrl(provider.baseUrl);
                      setModelName(provider.model);
                      setProbeMsg('');
                    }}
                    className="rounded-lg border px-2 py-1 disabled:opacity-50"
                    style={{ borderColor: 'var(--pf-border)' }}
                  >
                    {provider.name}
                  </button>
                ))}
              </div>
              <div className="opacity-80">仅使用信任的 API 地址。Key 由当前网页直接发送给该地址，不能防御恶意脚本或浏览器扩展；不建议在公共设备使用。更改地址将清除旧 Key。</div>
              <input
                data-testid="byok-base-url"
                aria-label="API Base URL"
                value={baseUrl}
                disabled={busy}
                onChange={(e) => { setBaseUrl(e.target.value); clearKey(); }}
                placeholder="OpenAI Compatible Base URL"
                className="rounded-lg border px-2.5 py-1.5"
                style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}
              />
              <input
                data-testid="byok-api-key"
                aria-label="API Key"
                autoComplete="off"
                type="password"
                value={apiKey}
                disabled={busy}
                onChange={(e) => { setApiKey(e.target.value); setProbeMsg(''); setModels([]); setSaved(false); setActiveAiConfig(null); invalidateResult(); }}
                placeholder="API Key（仅内存，随请求发送至所填服务商）"
                className="rounded-lg border px-2.5 py-1.5"
                style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}
              />
              <input
                data-testid="byok-model"
                aria-label="模型名称"
                value={modelName}
                disabled={busy}
                onChange={(e) => { setModelName(e.target.value); setProbeMsg(''); setSaved(false); setActiveAiConfig(null); invalidateResult(); }}
                placeholder="Model name"
                className="rounded-lg border px-2.5 py-1.5"
                style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}
              />

              <div className="flex flex-wrap gap-1.5">
                {baseUrl.trim().replace(/\/+$/, '') === BYOK_PROVIDERS[0].baseUrl && ['deepseek-flash', 'deepseek-v4-pro'].map(id => (
                  <button key={id} type="button" disabled={busy}
                    onClick={() => { setModelName(id); setSaved(false); setActiveAiConfig(null); setProbeMsg(''); invalidateResult(); }}
                    className="rounded-lg border px-2 py-1" style={{ borderColor: 'var(--pf-border)' }}>{id}</button>
                ))}
              </div>
              {models.length > 0 && (
                <select data-testid="byok-model-list" aria-label="服务商模型目录" value={models.includes(modelName) ? modelName : ''}
                  disabled={busy}
                  onChange={e => { if (e.target.value) { setModelName(e.target.value); setSaved(false); setActiveAiConfig(null); setProbeMsg(''); invalidateResult(); } }}
                  className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: 'var(--pf-border)', backgroundColor: 'var(--pf-surface-elevated)' }}>
                  <option value="">从服务商目录选择模型</option>
                  {models.map(id => <option key={id} value={id}>{id}</option>)}
                </select>
              )}
              <div className="flex flex-wrap gap-2">
                <button type="button" data-testid="btn-save-byok" disabled={busy || !apiKey.trim()}
                  onClick={handleSave} className="rounded-lg border px-2.5 py-1.5 disabled:opacity-50" style={{ borderColor: 'var(--pf-border)' }}>
                  {saved ? '本页面已保存' : '保存至本页面内存'}
                </button>
                <button type="button" data-testid="btn-clear-byok" disabled={busy}
                  onClick={() => clearAllKeys()} className="rounded-lg border px-2.5 py-1.5 disabled:opacity-50" style={{ borderColor: 'var(--pf-border)' }}>清除密钥</button>
              </div>
              <div className="opacity-80">手动保存仅在本次页面有效；长期使用请导入上方加密保险库。测试模型目录不代表模型能生成；运行建模将发送题干及模型 Schema，最多 3 次付费请求。</div>
              <button
                type="button"
                data-testid="btn-test-byok-connection"
                disabled={busy || !baseUrl.trim() || !apiKey.trim()}
                onClick={handleProbe}
                className="rounded-lg border px-2.5 py-1.5 disabled:opacity-50"
                style={{ borderColor: 'var(--pf-border)' }}
              >
                {probing ? '正在测试连通性...' : '测试连通性'}
              </button>
              {probeMsg && <div role="status" data-testid="byok-probe-status">{probeMsg}</div>}
              <button type="button" data-testid="btn-provider-fixture-check" disabled={busy||!baseUrl.trim()||!apiKey.trim()||!modelName.trim()}
                onClick={()=>void handleProviderCheck()} className="rounded-lg border px-2.5 py-1.5 disabled:opacity-40">执行固定 RC 题干自检（1 次 API 请求）</button>
              <p className="opacity-80">仅在点击后发送内置虚构题干，不发送上方题干、不修改场景、不自动重试；可能产生 API 费用。仅校验该题的候选提取与原始单位，不等于通用物理解题能力。</p>
              {providerCheck&&<div data-testid="provider-fixture-result" data-check-status={providerCheck.status} className="rounded border p-2 space-y-1">
                <div className={providerCheck.status==='matched'?'text-emerald-400':'text-amber-400'}>{providerCheck.status==='matched'?'固定样例候选提取匹配':providerCheck.status==='mismatch'?'固定样例候选提取不匹配':'请求未成功：'+providerCheck.failureCode}</div>
                {providerCheck.checks&&<div>模板 {providerCheck.checks.correctTemplate?'匹配':'不匹配'} · 条件 {providerCheck.checks.completeFields?'完整':'不完整'} · 数值 {providerCheck.checks.originalValues?'匹配':'不匹配'} · 原始单位 {providerCheck.checks.originalUnits?'匹配':'不匹配'} · 未决项 {providerCheck.checks.noUnresolved?'无':'有'}</div>}
                <div>仅针对所配置端点与本题，不认证服务商身份；导出不含密钥、URL、模型名或原始响应。</div>
                <button type="button" data-testid="btn-export-provider-check" disabled={busy} onClick={downloadProviderCheck} className="rounded border px-2 py-1">导出非敏感自检结果 JSON</button>
              </div>}
            </div>
          )}
        </div>

        <ControlledIntentPanel prompt={prompt} busy={busy} online={useByok} initialEvidenceText={initialEvidenceText}
          beginTask={beginTask} endTask={endTask}
          extractOnline={(text,signal)=>requestByokIntentProposal(config,text,signal)}
          onApply={scene=>{onApplyScene(scene.modelId,scene.presetId,scene.params);onClose();}}
          onOpenAnalysis={onOpenAnalysis}/>
        {(running||probing)&&<button type="button" data-testid="btn-cancel-ai-task" onClick={cancelTask}
          className="rounded-lg border px-3 py-2 text-sm">取消当前 AI / 物理任务</button>}
        <div className="text-xs opacity-80">通用演示模式：离线默认预设或在线 SceneDSL 候选，仅检查短程引擎可运行性，未进行题干独立校验。</div>
        <button
          type="button"
          data-testid="btn-run-ai-copilot"
          disabled={busy || !prompt.trim() || (useByok && (!apiKey.trim() || !baseUrl.trim() || !modelName.trim()))}
          onClick={handleRun}
          className="pf-touch-target inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 font-semibold text-sm bg-sky-500 text-slate-950 cursor-pointer disabled:opacity-50"
        >
          <Sparkles className="w-4 h-4" />
          <span>{running ? '正在无头物理验算与自修正...' : useByok ? '在线生成 + 物理审计（消耗 API 额度）' : '离线生成默认演示 + 运行审计'}</span>
        </button>

        {useByok && !apiKey.trim() && <div className="text-xs opacity-80">请输入 API Key，或取消在线模式使用离线建模。</div>}
        {statusMsg && (
          <div data-testid="byok-run-status" role="status" className="text-xs px-3 py-2 rounded-lg border" style={{ borderColor: 'var(--pf-border)' }}>
            {statusMsg}
          </div>
        )}

        {result && !result.accepted && <ul className="text-xs list-disc pl-5">
          {result.lastAudit.errors.map((error, i) => <li key={i}>{error}</li>)}
        </ul>}
        {result?.finalScene && (
          <div ref={resultRef} data-testid="byok-result-card" className="rounded-xl border p-3 space-y-2 text-xs" style={{ borderColor: 'var(--pf-border)' }}>
            <div className="flex items-center justify-between">
              <span className={`font-bold flex items-center gap-1 ${result.accepted ? 'text-emerald-400' : 'text-amber-400'}`}>
                {result.accepted && <CheckCircle2 className="w-4 h-4" />}
                模型: {result.finalScene.modelId}
              </span>
              <button
                type="button"
                data-testid="btn-apply-ai-scene"
                disabled={!result.accepted || busy}
                onClick={() => {
                  if (!result.accepted || !result.finalScene) return;
                  onApplyScene(
                    result.finalScene!.modelId,
                    result.finalScene!.presetId,
                    result.finalScene!.params as ParamRecord
                  );
                  onClose();
                }}
                className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-emerald-500 text-slate-950 font-semibold cursor-pointer disabled:opacity-50"
              >
                <Play className="w-3.5 h-3.5" />
                <span>作为未验证题意的演示载入</span>
              </button>
            </div>
            <pre className="p-2 rounded-lg overflow-x-auto max-h-48 bg-slate-950/50">
              {JSON.stringify(result.finalScene, null, 2)}
            </pre>
          </div>
        )}
      </div>
    </div>
  );
};

export default AiCopilotDrawer;
