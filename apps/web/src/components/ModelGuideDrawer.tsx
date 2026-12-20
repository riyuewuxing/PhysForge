import React, { useEffect, useMemo, useRef, useState } from 'react';
import katex from 'katex';
import {
  Activity,
  BookOpen,
  Compass,
  Eye,
  GraduationCap,
  Info,
  Layers,
  ListOrdered,
  Sigma,
  Sliders,
  Sparkles,
  Table2,
  X,
} from 'lucide-react';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import {
  isSimulationPluginV3,
  type AnyParamFieldSpec,
  type FormulaDisplayItem,
  type ParamRecord,
  type SimulationPluginV2,
} from '@physforge/sim-sdk';
import { getModelGuide } from './modelGuides.js';
import { getModelGuideDetail } from './modelGuideDetails.js';
import { WidgetControls, useWidgetTransform } from './WidgetControls.js';
import '../secondary-reference.css';

interface ModelGuideDrawerProps {
  plugin: AnySimulationPlugin;
  params?: ParamRecord;
  activePresetId: string | null;
  storyDeckCount: number;
  onApplyPreset: (presetId: string) => void;
  onClose: () => void;
}

type GuideTabId = 'all' | 'formulas' | 'derivation' | 'classroom';

const GUIDE_TABS: readonly { readonly id: GuideTabId; readonly label: string }[] = [
  { id: 'all', label: '全部详解' },
  { id: 'formulas', label: '核心公式与变量' },
  { id: 'derivation', label: '原理推导' },
  { id: 'classroom', label: '课堂演示与预设' },
];

const latexCache = new Map<string, string>();
function renderGuideLatex(latex: string, displayMode = false): string {
  const cacheKey = `${displayMode ? 'D' : 'I'}:${latex}`;
  const hit = latexCache.get(cacheKey);
  if (hit !== undefined) return hit;
  const html = katex.renderToString(latex, {
    throwOnError: false,
    displayMode,
    strict: false,
  });
  if (latexCache.size >= 256) {
    const firstKey = latexCache.keys().next().value;
    if (firstKey !== undefined) latexCache.delete(firstKey);
  }
  latexCache.set(cacheKey, html);
  return html;
}

function formatParamValue(field: AnyParamFieldSpec, value: unknown): string {
  const actual = value ?? field.defaultValue;
  if (field.kind === 'number') {
    const num = typeof actual === 'number' && Number.isFinite(actual) ? actual : field.defaultValue;
    const formatted = Number.isInteger(num) ? String(num) : Number(num.toFixed(3)).toString();
    return field.unit ? `${formatted} ${field.unit}` : formatted;
  }
  if (field.kind === 'boolean') {
    return actual ? '开启' : '关闭';
  }
  const matched = field.options.find((opt) => opt.value === actual);
  return matched ? matched.label : String(actual);
}

function formatParamRange(field: AnyParamFieldSpec): string {
  if (field.kind === 'number') {
    const unitSuffix = field.unit ? ` ${field.unit}` : '';
    return `${field.min} ~ ${field.max}${unitSuffix}`;
  }
  if (field.kind === 'boolean') {
    return '开 / 关';
  }
  const labels = field.options.map((opt) => opt.label);
  return labels.length <= 4 ? labels.join(' / ') : `${labels.slice(0, 3).join(' / ')} 等 ${labels.length} 项`;
}

export const ModelGuideDrawer: React.FC<ModelGuideDrawerProps> = ({
  plugin,
  params,
  activePresetId,
  storyDeckCount,
  onApplyPreset,
  onClose,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>('all');
  const guide = getModelGuide(plugin.meta.id);
  const detail = getModelGuideDetail(plugin.meta.id);
  const v2 = plugin as SimulationPluginV2;
  const has3d = v2.renderMode === 'hybrid' || v2.renderMode === 'three3d';
  const hasFbd = Boolean(v2.getForceVectors);
  const hasFrames = Boolean(v2.referenceFrames?.length);
  const hasLiveFormula = isSimulationPluginV3(plugin) && Boolean(plugin.liveFormulas?.length);
  const activePreset = plugin.presets.find((preset) => preset.id === activePresetId) ?? null;
  const modalRef = useRef<HTMLDivElement>(null);
  const guideWidget = useWidgetTransform('model-guide-modal', 'center center');

  const effectiveParams = useMemo<ParamRecord>(() => {
    const merged: ParamRecord = {};
    for (const field of plugin.paramSchema) {
      merged[field.key] = params?.[field.key] ?? field.defaultValue;
    }
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        if (merged[k] === undefined) merged[k] = v;
      }
    }
    return merged;
  }, [plugin, params]);

  const activeParamFields = useMemo(
    () => (plugin.getParamFields ? plugin.getParamFields(effectiveParams) : plugin.paramSchema),
    [plugin, effectiveParams]
  );

  const activeTelemetry = useMemo(
    () => (plugin.getTelemetryChannels ? plugin.getTelemetryChannels(effectiveParams) : plugin.telemetryChannels),
    [plugin, effectiveParams]
  );

  const liveFormulas = useMemo<readonly FormulaDisplayItem[]>(() => {
    if (!plugin.formatFormulas) return [];
    let tempState: unknown;
    try {
      tempState = plugin.engine.createInitialState(effectiveParams);
      return plugin.formatFormulas(tempState, effectiveParams) ?? [];
    } catch {
      return [];
    } finally {
      if (tempState !== undefined) {
        try {
          plugin.engine.disposeState?.(tempState);
        } catch {
          // ignore cleanup errors on temporary state
        }
      }
    }
  }, [plugin, effectiveParams]);

  useEffect(() => {
    setActiveTab('all');
  }, [plugin.meta.id]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.isComposing) {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [onClose]);

  const showOverview = activeTab === 'all' || activeTab === 'derivation';
  const showFormulasAndVars = activeTab === 'all' || activeTab === 'formulas';
  const showDerivation = activeTab === 'all' || activeTab === 'derivation';
  const showClassroom = activeTab === 'all' || activeTab === 'classroom';

  return (
    <div
      data-testid="model-guide-backdrop"
      className="pf-sec-backdrop fixed inset-0 z-[70] flex items-center justify-center p-4"
      style={{ backgroundColor: 'var(--pf-ref-backdrop-scrim, rgba(8, 9, 12, 0.72))' }}
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        data-testid="model-guide-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pf-model-guide-title"
        className="pf-sec-modal-shell relative flex max-w-4xl flex-col overflow-hidden"
        style={{
          width: 'min(94vw, 880px)',
          maxHeight: 'min(90vh, calc(100dvh - 32px))',
          backgroundColor: 'var(--pf-ref-surface, rgba(36, 40, 48, 0.96))',
          ...guideWidget.style,
        }}
      >
        {/* 头部：模型名称、教材与能力角标 */}
        <header className="pf-sec-divider flex items-start justify-between gap-4 border-b px-5 py-4">
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold"
                style={{ background: 'var(--pf-ref-cyan-soft)', color: 'var(--pf-ref-cyan)' }}
              >
                <Info className="h-3.5 w-3.5" />
                模型教学详解
              </span>
              <span
                className="rounded-full px-2 py-0.5 text-[11px] font-medium"
                style={{ background: 'var(--pf-ref-blue-soft)', color: 'var(--pf-ref-blue)' }}
              >
                {plugin.meta.difficulty}
              </span>
              <span className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>
                {plugin.meta.textbookRef}
              </span>
            </div>
            <h2
              id="pf-model-guide-title"
              className="text-lg font-semibold leading-snug tracking-tight"
              style={{ color: 'var(--pf-ref-text)' }}
            >
              {plugin.meta.title}
            </h2>
            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
              {plugin.meta.curriculumTags.map((tag) => (
                <span
                  key={tag}
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{
                    background: 'var(--pf-ref-surface-recessed)',
                    color: 'var(--pf-ref-text-secondary)',
                    border: '1px solid var(--pf-ref-border)',
                  }}
                >
                  {tag}
                </span>
              ))}
              {has3d && (
                <span
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{ background: 'var(--pf-ref-cyan-soft)', color: 'var(--pf-ref-cyan)' }}
                >
                  支持 3D 空间视角
                </span>
              )}
              {hasFbd && (
                <span
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{ background: 'var(--pf-ref-emerald-soft)', color: 'var(--pf-ref-emerald)' }}
                >
                  支持实时受力图
                </span>
              )}
              {hasFrames && (
                <span
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{ background: 'var(--pf-ref-amber-soft)', color: 'var(--pf-ref-amber)' }}
                >
                  支持参考系切换
                </span>
              )}
              {hasLiveFormula && (
                <span
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{ background: 'var(--pf-ref-blue-soft)', color: 'var(--pf-ref-blue)' }}
                >
                  全屏可拖公式调参
                </span>
              )}
              {storyDeckCount > 0 && (
                <span
                  className="rounded px-1.5 py-0.5 text-[11px]"
                  style={{ background: 'var(--pf-ref-amber-soft)', color: 'var(--pf-ref-amber)' }}
                >
                  含 {storyDeckCount} 套分镜课件
                </span>
              )}
            </div>
          </div>
          <button
            type="button"
            data-testid="btn-close-model-guide"
            aria-label="关闭模型简介"
            onClick={onClose}
            className="pf-sec-btn grid h-8 w-8 shrink-0 place-items-center rounded-lg cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </header>

        {/* 分区切换标签条 */}
        <nav
          data-testid="model-guide-tabs"
          aria-label="模型详情板块切换"
          className="pf-sec-divider flex flex-wrap items-center gap-1.5 border-b px-5 py-2"
          style={{ background: 'var(--pf-ref-surface-recessed)' }}
        >
          {GUIDE_TABS.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                data-testid={`guide-tab-${tab.id}`}
                aria-pressed={active}
                onClick={() => setActiveTab(tab.id)}
                className="rounded-full px-3 py-1 text-xs font-medium transition cursor-pointer"
                style={
                  active
                    ? {
                        background: 'var(--pf-ref-cyan-soft)',
                        color: 'var(--pf-ref-cyan)',
                        border: '1px solid var(--pf-ref-border-cyan)',
                      }
                    : {
                        background: 'transparent',
                        color: 'var(--pf-ref-text-muted)',
                        border: '1px solid transparent',
                      }
                }
              >
                {tab.label}
              </button>
            );
          })}
        </nav>

        {/* 主体：概览 + 核心公式 + 变量参数 + 原理推导 + 课堂演示步骤 + 预设速览 */}
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 text-sm leading-relaxed">
          {/* 1. 四段式核心定位 */}
          {showOverview &&
            (guide ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <section className="pf-sec-card space-y-1.5 p-3.5" data-testid="model-guide-what">
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-cyan)' }}>
                    <Layers className="h-3.5 w-3.5" />
                    <span>建了什么模（物理对象与假设）</span>
                  </div>
                  <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                    {guide.what}
                  </p>
                </section>

                <section className="pf-sec-card space-y-1.5 p-3.5" data-testid="model-guide-why">
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-blue)' }}>
                    <BookOpen className="h-3.5 w-3.5" />
                    <span>讲什么 / 为什么做（规律与目标）</span>
                  </div>
                  <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                    {guide.why}
                  </p>
                </section>

                <section className="pf-sec-card space-y-1.5 p-3.5" data-testid="model-guide-observe">
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-amber)' }}>
                    <Eye className="h-3.5 w-3.5" />
                    <span>看什么（临界现象与易错点）</span>
                  </div>
                  <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                    {guide.observe}
                  </p>
                </section>

                <section className="pf-sec-card space-y-1.5 p-3.5" data-testid="model-guide-interact">
                  <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-emerald)' }}>
                    <Sliders className="h-3.5 w-3.5" />
                    <span>怎么玩（建议调参与交互）</span>
                  </div>
                  <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                    {guide.interact}
                  </p>
                </section>
              </div>
            ) : (
              <section className="pf-sec-card p-3.5 text-[13px]" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                当前模型对应「{plugin.meta.textbookRef}」，可通过右侧预设与滑块调节物理参数，并观察画布与实时示波器变化。
              </section>
            ))}

          {/* 2. 核心物理公式（精选权威定律 + 当前工况实时公式） */}
          {showFormulasAndVars && (detail?.formulas.length || liveFormulas.length > 0) && (
            <section className="space-y-2.5" data-testid="model-guide-formulas">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-cyan)' }}>
                  <Sigma className="h-3.5 w-3.5" />
                  <span>核心物理公式与适用条件</span>
                </div>
                {detail && (
                  <span className="text-[11px]" style={{ color: 'var(--pf-ref-text-muted)' }}>
                    共 {detail.formulas.length} 条核心定律
                  </span>
                )}
              </div>

              {detail && detail.formulas.length > 0 && (
                <div className="grid grid-cols-1 gap-2.5">
                  {detail.formulas.map((formula, idx) => (
                    <div
                      key={`${formula.name}-${idx}`}
                      className="pf-sec-card space-y-2 p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold" style={{ color: 'var(--pf-ref-text)' }}>
                          {formula.name}
                        </span>
                      </div>
                      <div
                        className="pf-sec-recessed overflow-x-auto rounded-lg px-3 py-2 text-center text-sm"
                        style={{ color: 'var(--pf-ref-text)' }}
                        dangerouslySetInnerHTML={{ __html: renderGuideLatex(formula.latex, false) }}
                      />
                      <p className="text-xs leading-relaxed" style={{ color: 'var(--pf-ref-text-muted)' }}>
                        {formula.condition}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {liveFormulas.length > 0 && (
                <div
                  data-testid="model-guide-live-formulas"
                  className="pf-sec-recessed space-y-2 rounded-xl p-3.5"
                  style={{ border: '1px solid var(--pf-ref-border)' }}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--pf-ref-emerald)' }}>
                    <span>当前参数工况实时方程（初态代入）</span>
                    <span className="text-[11px] font-normal" style={{ color: 'var(--pf-ref-text-muted)' }}>
                      随右侧滑块实时联动
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {liveFormulas.slice(0, 4).map((item) => (
                      <div
                        key={item.id}
                        className="space-y-1 rounded-lg px-2.5 py-2"
                        style={{
                          background: 'var(--pf-ref-surface)',
                          border: '1px solid var(--pf-ref-border)',
                        }}
                      >
                        <div className="text-[11px] font-medium" style={{ color: 'var(--pf-ref-text-muted)' }}>
                          {item.label}
                        </div>
                        <div
                          className="overflow-x-auto text-xs"
                          style={{ color: 'var(--pf-ref-text)' }}
                          dangerouslySetInnerHTML={{ __html: renderGuideLatex(item.latex, false) }}
                        />
                        {item.substitutedLatex && (
                          <div
                            className="overflow-x-auto text-[11px]"
                            style={{ color: 'var(--pf-ref-emerald)' }}
                            dangerouslySetInnerHTML={{ __html: renderGuideLatex(item.substitutedLatex, false) }}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}

          {/* 3. 变量、可调参数与监测观测量说明 */}
          {showFormulasAndVars && (
            <section className="space-y-2.5" data-testid="model-guide-variables">
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-blue)' }}>
                <Table2 className="h-3.5 w-3.5" />
                <span>核心物理量符号与模型参数说明</span>
              </div>

              {detail && detail.variables.length > 0 && (
                <div className="pf-sec-card overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr
                        className="border-b text-[11px]"
                        style={{
                          borderColor: 'var(--pf-ref-border)',
                          color: 'var(--pf-ref-text-muted)',
                          background: 'var(--pf-ref-surface-recessed)',
                        }}
                      >
                        <th className="px-3 py-2 font-semibold">符号</th>
                        <th className="px-3 py-2 font-semibold">物理量</th>
                        <th className="px-3 py-2 font-semibold">单位</th>
                        <th className="px-3 py-2 font-semibold">在本模型中的含义与作用</th>
                      </tr>
                    </thead>
                    <tbody>
                      {detail.variables.map((v, idx) => (
                        <tr
                          key={`${v.symbol}-${idx}`}
                          className="border-b last:border-b-0"
                          style={{ borderColor: 'var(--pf-ref-border)' }}
                        >
                          <td className="whitespace-nowrap px-3 py-2 font-medium" style={{ color: 'var(--pf-ref-cyan)' }}>
                            <span dangerouslySetInnerHTML={{ __html: renderGuideLatex(v.symbol, false) }} />
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-medium" style={{ color: 'var(--pf-ref-text)' }}>
                            {v.name}
                          </td>
                          <td className="whitespace-nowrap px-3 py-2 font-mono text-[11px]" style={{ color: 'var(--pf-ref-text-muted)' }}>
                            {v.unit}
                          </td>
                          <td className="px-3 py-2 leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                            {v.meaning}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {/* 自动同步插件当前模式下的可调参数与示波器观测量 */}
              <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
                {activeParamFields.length > 0 && (
                  <div className="pf-sec-card space-y-2 p-3" data-testid="model-guide-params-table">
                    <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--pf-ref-text-muted)' }}>
                      <span>当前面板可调参数（共 {activeParamFields.length} 项）</span>
                      <span>当前值 / 范围</span>
                    </div>
                    <div className="space-y-1.5">
                      {activeParamFields.map((field) => (
                        <div
                          key={field.key}
                          className="flex items-start justify-between gap-2 rounded-md px-2 py-1 text-xs"
                          style={{ background: 'var(--pf-ref-surface-recessed)' }}
                        >
                          <div className="min-w-0">
                            <span className="font-medium" style={{ color: 'var(--pf-ref-text)' }}>
                              {field.label}
                            </span>
                            {field.description && (
                              <div className="text-[11px]" style={{ color: 'var(--pf-ref-text-muted)' }}>
                                {field.description}
                              </div>
                            )}
                          </div>
                          <div className="shrink-0 text-right font-mono text-[11px]">
                            <div style={{ color: 'var(--pf-ref-cyan)' }}>
                              {formatParamValue(field, effectiveParams[field.key])}
                            </div>
                            <div style={{ color: 'var(--pf-ref-text-muted)' }}>
                              {formatParamRange(field)}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {activeTelemetry.length > 0 && (
                  <div className="pf-sec-card space-y-2 p-3" data-testid="model-guide-telemetry-table">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--pf-ref-text-muted)' }}>
                      <Activity className="h-3.5 w-3.5" />
                      <span>实时监测观测量 / 示波器通道（共 {activeTelemetry.length} 路）</span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {activeTelemetry.map((ch) => (
                        <div
                          key={ch.key}
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs"
                          style={{
                            background: 'var(--pf-ref-surface-recessed)',
                            border: '1px solid var(--pf-ref-border)',
                          }}
                        >
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: ch.color }}
                            aria-hidden="true"
                          />
                          <span className="font-medium" style={{ color: 'var(--pf-ref-text)' }}>
                            {ch.label}
                          </span>
                          {ch.unit && (
                            <span className="font-mono text-[11px]" style={{ color: 'var(--pf-ref-text-muted)' }}>
                              ({ch.unit})
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}

          {/* 4. 原理推导要点（分步逻辑链） */}
          {showDerivation && detail && detail.derivation.length > 0 && (
            <section className="space-y-2.5" data-testid="model-guide-derivation">
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-amber)' }}>
                <GraduationCap className="h-3.5 w-3.5" />
                <span>原理推导要点（核心逻辑链）</span>
              </div>
              <ol className="space-y-2.5">
                {detail.derivation.map((step, idx) => (
                  <li key={`${step.title}-${idx}`} className="pf-sec-card space-y-2 p-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="grid h-5 w-5 shrink-0 place-items-center rounded-full font-mono text-[11px] font-bold"
                        style={{ background: 'var(--pf-ref-amber-soft)', color: 'var(--pf-ref-amber)' }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-xs font-semibold" style={{ color: 'var(--pf-ref-text)' }}>
                        {step.title.replace(/^\d+\.\s*/, '')}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                      {step.detail}
                    </p>
                    {step.latex && (
                      <div
                        className="pf-sec-recessed overflow-x-auto rounded-lg px-3 py-1.5 text-xs"
                        style={{ color: 'var(--pf-ref-text)' }}
                        dangerouslySetInnerHTML={{ __html: renderGuideLatex(step.latex, false) }}
                      />
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* 5. 课堂演示步骤 */}
          {showClassroom && detail && detail.demoSteps.length > 0 && (
            <section className="space-y-2.5" data-testid="model-guide-demo-steps">
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-emerald)' }}>
                <ListOrdered className="h-3.5 w-3.5" />
                <span>课堂演示建议步骤（一线实操流程）</span>
              </div>
              <ol className="space-y-2">
                {detail.demoSteps.map((step, idx) => (
                  <li key={`${step.stage}-${idx}`} className="pf-sec-card space-y-1.5 p-3.5">
                    <div className="flex items-center gap-2">
                      <span
                        className="rounded-full px-2 py-0.5 text-[11px] font-semibold"
                        style={{ background: 'var(--pf-ref-emerald-soft)', color: 'var(--pf-ref-emerald)' }}
                      >
                        步骤 {idx + 1} · {step.stage}
                      </span>
                    </div>
                    <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text-secondary)' }}>
                      {step.action}
                    </p>
                    {step.prompt && (
                      <div
                        className="rounded-lg px-3 py-1.5 text-xs leading-relaxed"
                        style={{
                          background: 'var(--pf-ref-amber-soft)',
                          color: 'var(--pf-ref-text)',
                          borderLeft: '3px solid var(--pf-ref-amber)',
                        }}
                      >
                        <strong style={{ color: 'var(--pf-ref-amber)' }}>课堂追问：</strong>
                        {step.prompt}
                      </div>
                    )}
                  </li>
                ))}
              </ol>
            </section>
          )}

          {/* 6. 当前预设重点说明 */}
          {showClassroom && activePreset && (
            <section
              data-testid="model-guide-active-preset"
              className="pf-sec-recessed space-y-1 rounded-xl p-3.5"
              style={{ border: '1px solid var(--pf-ref-border-cyan)' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-cyan)' }}>
                <Sparkles className="h-3.5 w-3.5" />
                <span>当前正在演示的预设：{activePreset.name}</span>
              </div>
              {activePreset.description ? (
                <p className="text-[13px] leading-relaxed" style={{ color: 'var(--pf-ref-text)' }}>
                  {activePreset.description}
                </p>
              ) : (
                <p className="text-xs" style={{ color: 'var(--pf-ref-text-muted)' }}>
                  可在右侧参数栏自由调整关键物理量，或点击下方其他内置典型情境对比。
                </p>
              )}
            </section>
          )}

          {/* 7. 全部内置预设速览（支持一键切换） */}
          {showClassroom && plugin.presets.length > 0 && (
            <section className="space-y-2" data-testid="model-guide-presets">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--pf-ref-text-muted)' }}>
                  <Compass className="h-3.5 w-3.5" />
                  <span>本模型内置典型场景（点击直接切换，共 {plugin.presets.length} 个）</span>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {plugin.presets.map((preset) => {
                  const isActive = preset.id === activePresetId;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      data-testid={`guide-preset-${preset.id}`}
                      onClick={() => {
                        onApplyPreset(preset.id);
                        onClose();
                      }}
                      className="pf-sec-card flex flex-col items-start gap-1 p-2.5 text-left transition hover:brightness-110 cursor-pointer"
                      style={
                        isActive
                          ? { borderColor: 'var(--pf-ref-cyan)', boxShadow: 'var(--pf-ref-cyan-glow)' }
                          : undefined
                      }
                    >
                      <div className="flex w-full items-center justify-between gap-2">
                        <span className="text-xs font-semibold" style={{ color: 'var(--pf-ref-text)' }}>
                          {preset.name}
                        </span>
                        {isActive && (
                          <span
                            className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{ background: 'var(--pf-ref-cyan-soft)', color: 'var(--pf-ref-cyan)' }}
                          >
                            当前
                          </span>
                        )}
                      </div>
                      {preset.description && (
                        <span className="line-clamp-2 text-[11px] leading-snug" style={{ color: 'var(--pf-ref-text-muted)' }}>
                          {preset.description}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </section>
          )}
        </div>

        <footer className="pf-sec-divider flex items-center justify-between border-t px-5 py-2.5 text-[11px]" style={{ color: 'var(--pf-ref-text-muted)' }}>
          <span>按 Esc 或点击空白处关闭 · 切换场景后可按空格开始/暂停仿真</span>
          <button
            type="button"
            onClick={onClose}
            className="pf-sec-btn px-3 py-1 text-xs cursor-pointer"
          >
            知道了
          </button>
        </footer>
        <WidgetControls
          id="model-guide-modal"
          label="模型简介"
          corner="se"
          movePosition="top-center"
          centeredOrigin
          targetRef={modalRef}
        />
      </div>
    </div>
  );
};
