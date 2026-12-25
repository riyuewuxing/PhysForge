import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Compass, X } from 'lucide-react';
import type { ExperimentDefinition } from './experimentCatalog.js';

export interface ExperimentBannerProps {
  readonly experiment: ExperimentDefinition;
  readonly activePresetId: string | null;
  readonly theme: 'chalkboard' | 'projector';
  readonly onSelectPreset: (presetId: string) => void;
  readonly onDismiss: () => void;
}

export const ExperimentBanner: React.FC<ExperimentBannerProps> = ({
  experiment,
  activePresetId,
  theme,
  onSelectPreset,
  onDismiss,
}) => {
  const [expanded, setExpanded] = useState(false);
  const paper = theme === 'projector';
  const presetChoices = [experiment.presetId, ...(experiment.comparePresetIds ?? [])];

  return (
    <section
      data-testid="experiment-task-banner"
      data-experiment-id={experiment.id}
      aria-label={`${experiment.code} ${experiment.title}`}
      className="pointer-events-auto absolute left-3 top-3 z-20 max-w-[min(560px,calc(100vw-350px))] rounded-xl border px-3 py-2 shadow-xl backdrop-blur-xl"
      style={{
        borderColor: paper ? 'rgba(2,132,199,0.35)' : 'rgba(56,189,248,0.35)',
        backgroundColor: paper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)',
        color: paper ? '#0f172a' : '#f1f5f9',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
            <Compass className="h-3.5 w-3.5 shrink-0 text-sky-400" />
            <span className="rounded bg-sky-500/20 px-1.5 py-0.5 font-mono text-[10px] text-sky-400">
              {experiment.code}
            </span>
            <span data-testid="experiment-task-title" className="truncate">
              {experiment.title}
            </span>
          </div>
          <p
            data-testid="experiment-task-question"
            className="mt-1 text-[11px] leading-snug"
            style={{ color: paper ? '#334155' : '#cbd5e1' }}
          >
            {experiment.question}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <button
            type="button"
            data-testid="experiment-task-toggle"
            aria-expanded={expanded}
            onClick={() => setExpanded((v) => !v)}
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-md hover:bg-white/10"
            title={expanded ? '收起实验步骤' : '展开实验步骤与边界'}
          >
            {expanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            data-testid="experiment-task-dismiss"
            onClick={onDismiss}
            className="grid h-6 w-6 cursor-pointer place-items-center rounded-md hover:bg-white/10"
            title="退出实验任务卡"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {expanded && (
        <div
          className="mt-2 space-y-1.5 border-t pt-2 text-[11px]"
          style={{ borderColor: paper ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.2)' }}
        >
          <ol className="list-inside list-decimal space-y-0.5" style={{ color: paper ? '#334155' : '#cbd5e1' }}>
            {experiment.steps.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
          <div style={{ color: paper ? '#0369a1' : '#7dd3fc' }}>预期结论：{experiment.expectedSummary}</div>
          <div style={{ color: paper ? '#64748b' : '#94a3b8' }}>适用边界：{experiment.boundaryNote}</div>
          {presetChoices.length > 1 && (
            <div className="flex flex-wrap gap-1 pt-0.5">
              {presetChoices.map((pid, idx) => {
                const active = activePresetId === pid;
                return (
                  <button
                    key={pid}
                    type="button"
                    onClick={() => onSelectPreset(pid)}
                    className="cursor-pointer rounded border px-1.5 py-0.5 font-mono text-[10px]"
                    style={{
                      borderColor: active ? '#38bdf8' : paper ? 'rgba(15,23,42,0.2)' : 'rgba(148,163,184,0.3)',
                      backgroundColor: active ? 'rgba(56,189,248,0.2)' : 'transparent',
                    }}
                  >
                    {idx === 0 ? '主工况' : `对照${idx}`}: {pid}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
