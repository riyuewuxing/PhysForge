import React, { useEffect, useRef } from 'react';
import { BookOpen, Compass, Eye, Info, Layers, Sliders, Sparkles, X } from 'lucide-react';
import type { AnySimulationPlugin } from '@physforge/simulations/registry';
import { isSimulationPluginV3, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { getModelGuide } from './modelGuides.js';
import { WidgetControls, useWidgetTransform } from './WidgetControls.js';
import '../secondary-reference.css';

interface ModelGuideDrawerProps {
  plugin: AnySimulationPlugin;
  activePresetId: string | null;
  storyDeckCount: number;
  onApplyPreset: (presetId: string) => void;
  onClose: () => void;
}

export const ModelGuideDrawer: React.FC<ModelGuideDrawerProps> = ({
  plugin,
  activePresetId,
  storyDeckCount,
  onApplyPreset,
  onClose,
}) => {
  const guide = getModelGuide(plugin.meta.id);
  const v2 = plugin as SimulationPluginV2;
  const has3d = v2.renderMode === 'hybrid' || v2.renderMode === 'three3d';
  const hasFbd = Boolean(v2.getForceVectors);
  const hasFrames = Boolean(v2.referenceFrames?.length);
  const hasLiveFormula = isSimulationPluginV3(plugin) && Boolean(plugin.liveFormulas?.length);
  const activePreset = plugin.presets.find((preset) => preset.id === activePresetId) ?? null;
  const modalRef = useRef<HTMLDivElement>(null);
  const guideWidget = useWidgetTransform('model-guide-modal', 'center center');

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
        className="pf-sec-modal-shell relative flex max-w-3xl flex-col overflow-hidden"
        style={{
          width: 'min(92vw, 760px)',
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
                模型简介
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

        {/* 主体：四段式模型解读 + 预设说明与快速切换 */}
        <div className="min-h-0 flex-1 space-y-3.5 overflow-y-auto px-5 py-4 text-sm leading-relaxed">
          {guide ? (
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
          )}

          {/* 当前预设重点说明 */}
          {activePreset && (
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

          {/* 全部内置预设速览（支持一键切换） */}
          {plugin.presets.length > 0 && (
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
