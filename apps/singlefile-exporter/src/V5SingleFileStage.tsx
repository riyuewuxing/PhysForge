import React, { useCallback, useMemo, useState } from 'react';
import katex from 'katex';
import { Eye, EyeOff, Pause, Play, RotateCcw, Scissors, StepForward, SunMoon } from 'lucide-react';
import {
  resolveParamControl,
  resolvePluginParams,
  type AnyParamFieldSpec,
  type ParamRecord,
  type ParamValue,
  type SimulationPlugin,
} from '@physforge/sim-sdk';
import {
  DeclarativeSimCanvas,
  type DeclarativeTelemetrySummary,
} from '../../web/src/v5-scene/DeclarativeSimCanvas.js';
import type { DeclarativeSceneDefinition } from '../../web/src/v5-scene/DeclarativeSceneRegistry.js';
import type { V5Theme } from '../../web/src/v5-scene/SvgPrimitives.js';

export interface V5SingleFileStageProps {
  plugin: SimulationPlugin<ParamRecord, unknown>;
  scene: DeclarativeSceneDefinition<ParamRecord, unknown>;
}

function renderLatex(latex: string): string {
  try {
    return katex.renderToString(latex, {
      throwOnError: false,
      displayMode: false,
      strict: false,
    });
  } catch {
    return latex;
  }
}

export const V5SingleFileStage: React.FC<V5SingleFileStageProps> = ({ plugin, scene }) => {
  const initialPreset = useMemo(() => {
    if (__INITIAL_PRESET_ID__) {
      const found = plugin.presets.find((p) => p.id === __INITIAL_PRESET_ID__);
      if (found) return found;
    }
    if (__INITIAL_PRESET_DATA__?.presetId) {
      const found = plugin.presets.find((p) => p.id === __INITIAL_PRESET_DATA__?.presetId);
      if (found) return found;
    }
    return plugin.presets[0] ?? null;
  }, [plugin.presets]);

  const [activePresetId, setActivePresetId] = useState<string>(initialPreset?.id ?? '');
  const [params, setParams] = useState<ParamRecord>(() =>
    resolvePluginParams(
      plugin.paramSchema,
      (__INITIAL_PRESET_DATA__?.params as Partial<ParamRecord> | undefined) ?? initialPreset?.params
    )
  );
  const [activeLayers, setActiveLayers] = useState<string[]>(() =>
    __INITIAL_PRESET_DATA__?.visibleLayers ??
    initialPreset?.visibleLayers ??
    plugin.layers.filter((l) => l.defaultVisible).map((l) => l.id)
  );
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState(1);
  const [theme, setTheme] = useState<V5Theme>('chalkboard');
  const [poeMasked, setPoeMasked] = useState(false);
  const [oscilloscopeCollapsed, setOscilloscopeCollapsed] = useState(
    !(scene.showOscilloscopeByDefault ?? false)
  );
  const [resetViewNonce, setResetViewNonce] = useState(0);
  const [resetNonce, setResetNonce] = useState(0);
  const [stepOnceNonce, setStepOnceNonce] = useState(0);
  const [actionCommand, setActionCommand] = useState<{ id: string; nonce: number } | null>(null);
  const [telemetry, setTelemetry] = useState<DeclarativeTelemetrySummary>({
    t: 0,
    observables: {},
    events: [],
    invariants: [],
    formulaItems: [],
  });

  const fields = useMemo<readonly AnyParamFieldSpec[]>(() => {
    const dyn = (plugin as { getParamFields?: (p: ParamRecord) => readonly AnyParamFieldSpec[] }).getParamFields;
    return dyn ? dyn(params) : plugin.paramSchema;
  }, [plugin, params]);

  const declaredActions = useMemo(() => plugin.actions ?? [], [plugin.actions]);

  const handleTriggerAction = useCallback((actionId: string) => {
    setActionCommand((prev) => ({ id: actionId, nonce: (prev?.nonce ?? 0) + 1 }));
  }, []);

  const handleUpdateParamsBatch = useCallback((patch: Record<string, ParamValue>) => {
    setParams((prev) => resolvePluginParams(plugin.paramSchema, { ...prev, ...patch }));
  }, [plugin.paramSchema]);

  const handleSelectPreset = (presetId: string) => {
    const found = plugin.presets.find((p) => p.id === presetId);
    if (!found) return;
    setIsPlaying(false);
    setActivePresetId(found.id);
    setParams(resolvePluginParams(plugin.paramSchema, found.params));
    if (found.visibleLayers) setActiveLayers([...found.visibleLayers]);
    setResetNonce((n) => n + 1);
  };

  const paper = theme === 'projector';

  return (
    <main
      data-testid="singlefile-shell"
      data-model-id={plugin.meta.id}
      data-v5-svg="true"
      className="flex h-screen w-screen flex-col overflow-hidden"
      style={{
        backgroundColor: paper ? '#f8fafc' : '#08111f',
        color: paper ? '#0f172a' : '#f1f5f9',
      }}
    >
      {/* Compact singlefile classroom toolbar */}
      <header
        className="flex h-12 shrink-0 items-center justify-between gap-2 border-b px-3"
        style={{
          borderColor: paper ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.2)',
          backgroundColor: paper ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.92)',
        }}
      >
        <div className="flex min-w-0 items-center gap-2">
          <span className="truncate text-sm font-bold">{plugin.meta.title}</span>
          <span
            data-testid="sf-sim-time"
            className="shrink-0 rounded-full border px-2 py-0.5 font-mono text-xs"
            style={{
              borderColor: paper ? 'rgba(15,23,42,0.18)' : 'rgba(56,189,248,0.35)',
              color: paper ? '#0369a1' : '#38bdf8',
            }}
          >
            t = {telemetry.t.toFixed(2)} s
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {declaredActions.map((act) => (
            <button
              key={act.id}
              type="button"
              data-testid={`sf-btn-action-${act.id}`}
              onClick={() => handleTriggerAction(act.id)}
              title={act.description}
              className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-white"
              style={{
                backgroundColor:
                  act.variant === 'danger' ? '#e11d48' : act.variant === 'primary' ? '#0284c7' : '#334155',
              }}
            >
              {act.id === 'cut' && <Scissors className="h-3.5 w-3.5" />}
              <span>{act.label}</span>
            </button>
          ))}
          <button
            type="button"
            data-testid="btn-play-pause"
            onClick={() => setIsPlaying((p) => !p)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg bg-sky-500 px-3 text-xs font-semibold text-white hover:bg-sky-400"
          >
            {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            <span>{isPlaying ? '暂停' : '运行'}</span>
          </button>
          <button
            type="button"
            data-testid="btn-step"
            onClick={() => {
              setIsPlaying(false);
              setStepOnceNonce((n) => n + 1);
            }}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
            style={{ borderColor: paper ? 'rgba(15,23,42,0.18)' : 'rgba(148,163,184,0.3)' }}
            title="单步推演"
          >
            <StepForward className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="btn-reset"
            onClick={() => {
              setIsPlaying(false);
              setResetNonce((n) => n + 1);
              setResetViewNonce((n) => n + 1);
            }}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2.5 text-xs font-medium"
            style={{ borderColor: paper ? 'rgba(15,23,42,0.18)' : 'rgba(148,163,184,0.3)' }}
            title="重置"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="sf-btn-theme"
            onClick={() => setTheme((t) => (t === 'chalkboard' ? 'projector' : 'chalkboard'))}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-xs"
            style={{ borderColor: paper ? 'rgba(15,23,42,0.18)' : 'rgba(148,163,184,0.3)' }}
            title="切换黑板/投影白底"
          >
            <SunMoon className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="sf-btn-poe"
            onClick={() => setPoeMasked((m) => !m)}
            className="inline-flex h-8 cursor-pointer items-center gap-1 rounded-lg border px-2 text-xs"
            style={{ borderColor: paper ? 'rgba(15,23,42,0.18)' : 'rgba(148,163,184,0.3)' }}
            title="POE 预测遮罩"
          >
            {poeMasked ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {/* Main SVG stage + compact 272px right panel */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <DeclarativeSimCanvas
          plugin={plugin}
          scene={scene}
          params={params}
          activeLayers={activeLayers}
          isPlaying={isPlaying}
          playbackSpeed={playbackSpeed}
          poeMasked={poeMasked}
          theme={theme}
          autoFbdEnabled
          oscilloscopeCollapsed={oscilloscopeCollapsed}
          presentationMode={false}
          rightSidebarOpen
          resetViewNonce={resetViewNonce}
          resetNonce={resetNonce}
          stepOnceNonce={stepOnceNonce}
          actionCommand={actionCommand}
          onRequestPause={() => setIsPlaying(false)}
          onToggleOscilloscope={() => setOscilloscopeCollapsed((c) => !c)}
          onUpdateParamsBatch={handleUpdateParamsBatch}
          onTelemetryUpdate={setTelemetry}
        />

        {/* Right glass inspector (272px) */}
        <aside
          className="absolute right-3 top-3 bottom-3 z-20 flex w-[272px] flex-col gap-3 overflow-y-auto rounded-2xl border p-3 shadow-2xl backdrop-blur-xl"
          style={{
            borderColor: paper ? 'rgba(15,23,42,0.14)' : 'rgba(148,163,184,0.22)',
            backgroundColor: paper ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.82)',
          }}
        >
          {/* Presets */}
          {plugin.presets.length > 0 && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold opacity-70">课堂预设</label>
              <select
                data-testid="preset-select"
                value={activePresetId}
                onChange={(e) => handleSelectPreset(e.target.value)}
                className="w-full rounded-lg border px-2 py-1.5 text-xs outline-none"
                style={{
                  borderColor: paper ? 'rgba(15,23,42,0.2)' : 'rgba(148,163,184,0.3)',
                  backgroundColor: paper ? '#ffffff' : '#0f172a',
                  color: paper ? '#0f172a' : '#f1f5f9',
                }}
              >
                {plugin.presets.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Speed selector */}
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="opacity-70">倍速</span>
            <div className="flex gap-1">
              {[0.25, 0.5, 1, 2].map((sp) => (
                <button
                  key={sp}
                  type="button"
                  onClick={() => setPlaybackSpeed(sp)}
                  className="cursor-pointer rounded px-1.5 py-0.5 font-mono text-[11px]"
                  style={{
                    backgroundColor: playbackSpeed === sp ? '#0ea5e9' : 'rgba(148,163,184,0.16)',
                    color: playbackSpeed === sp ? '#ffffff' : 'inherit',
                  }}
                >
                  {sp}x
                </button>
              ))}
            </div>
          </div>

          {/* Dynamic parameters */}
          <div className="flex flex-col gap-2.5 border-t pt-2.5" style={{ borderColor: paper ? 'rgba(15,23,42,0.1)' : 'rgba(148,163,184,0.18)' }}>
            {fields.map((field) => {
              const val = params[field.key];
              if (field.kind === 'select') {
                return (
                  <div key={field.key}>
                    <label className="mb-1 block text-[11px] font-medium opacity-80">{field.label}</label>
                    <select
                      value={String(val ?? field.defaultValue)}
                      onChange={(e) => handleUpdateParamsBatch({ [field.key]: e.target.value })}
                      className="w-full rounded-lg border px-2 py-1 text-xs"
                      style={{
                        borderColor: paper ? 'rgba(15,23,42,0.2)' : 'rgba(148,163,184,0.3)',
                        backgroundColor: paper ? '#ffffff' : '#0f172a',
                        color: paper ? '#0f172a' : '#f1f5f9',
                      }}
                    >
                      {field.options.map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                );
              }
              if (field.kind === 'boolean') {
                return (
                  <label key={field.key} className="flex cursor-pointer items-center justify-between text-xs">
                    <span className="opacity-85">{field.label}</span>
                    <input
                      type="checkbox"
                      checked={Boolean(val)}
                      onChange={(e) => handleUpdateParamsBatch({ [field.key]: e.target.checked })}
                      className="h-4 w-4 accent-sky-500"
                    />
                  </label>
                );
              }
              const numVal = typeof val === 'number' ? val : field.defaultValue;
              const control = resolveParamControl(field, params, numVal);
              return (
                <div key={field.key}>
                  <div className="mb-0.5 flex items-center justify-between gap-2 text-[11px]">
                    <span className="min-w-0 truncate opacity-80" title={control.label}>{control.label}</span>
                    <span data-testid={`sf-param-value-${field.key}`} className="shrink-0 font-mono font-semibold tabular-nums text-sky-400">
                      {control.formattedValue}
                    </span>
                  </div>
                  <input
                    type="range"
                    data-testid={`sf-param-${field.key}`}
                    min={control.min}
                    max={control.max}
                    step={control.step}
                    value={control.value}
                    onChange={(e) => handleUpdateParamsBatch({ [field.key]: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer accent-sky-500"
                  />
                  {control.criticalStatus && (
                    <div
                      data-testid={`sf-param-critical-${field.key}`}
                      data-critical-kind={control.criticalStatus.kind}
                      className="mt-0.5 flex flex-wrap items-center justify-between gap-1 text-[10px] leading-tight"
                      style={{
                        color:
                          control.criticalStatus.kind === 'exact'
                            ? '#22c55e'
                            : control.criticalStatus.kind === 'near-below'
                              ? '#f43f5e'
                              : '#f59e0b',
                      }}
                    >
                      <span>{control.criticalStatus.badge}</span>
                      <span className="font-mono tabular-nums">{control.criticalStatus.deltaText}</span>
                    </div>
                  )}
                  {control.exactActions && control.exactActions.length > 0 && (
                    <div className="mt-1 flex flex-wrap gap-1">
                      {control.exactActions.map((act) => (
                        <button
                          key={act.id}
                          type="button"
                          data-testid={`sf-btn-exact-${field.key}-${act.id}`}
                          title={act.description}
                          onClick={() => handleUpdateParamsBatch({ [field.key]: act.value })}
                          className="cursor-pointer rounded border px-1.5 py-0.5 text-[10px] font-medium"
                          style={{
                            borderColor: 'rgba(56,189,248,0.45)',
                            backgroundColor: 'rgba(14,165,233,0.12)',
                            color: paper ? '#0369a1' : '#38bdf8',
                          }}
                        >
                          {act.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Live KaTeX formulas */}
          {telemetry.formulaItems.length > 0 && (
            <div className="flex flex-col gap-2 border-t pt-2.5" style={{ borderColor: paper ? 'rgba(15,23,42,0.1)' : 'rgba(148,163,184,0.18)' }}>
              <div className="text-[11px] font-semibold opacity-70">物理公式与实时读数</div>
              {telemetry.formulaItems.slice(0, 3).map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg border p-2 text-xs"
                  style={{
                    borderColor: paper ? 'rgba(15,23,42,0.12)' : 'rgba(148,163,184,0.18)',
                    backgroundColor: paper ? 'rgba(241,245,249,0.75)' : 'rgba(2,6,23,0.45)',
                  }}
                >
                  <div className="mb-1 text-[10px] font-medium opacity-70">{item.label}</div>
                  <div
                    className="overflow-x-auto"
                    dangerouslySetInnerHTML={{ __html: renderLatex(item.substitutedLatex || item.latex) }}
                  />
                </div>
              ))}
            </div>
          )}

          {/* Layer toggles */}
          {plugin.layers.length > 0 && (
            <div className="flex flex-col gap-1 border-t pt-2.5" style={{ borderColor: paper ? 'rgba(15,23,42,0.1)' : 'rgba(148,163,184,0.18)' }}>
              <div className="mb-0.5 text-[11px] font-semibold opacity-70">图层开关</div>
              {plugin.layers.map((layer) => {
                const checked = activeLayers.includes(layer.id);
                return (
                  <label key={layer.id} className="flex cursor-pointer items-center gap-2 text-[11px]">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setActiveLayers((prev) =>
                          prev.includes(layer.id)
                            ? prev.filter((id) => id !== layer.id)
                            : [...prev, layer.id]
                        )
                      }
                      className="h-3.5 w-3.5 accent-sky-500"
                    />
                    <span className="opacity-85">{layer.label}</span>
                  </label>
                );
              })}
            </div>
          )}
        </aside>
      </div>
    </main>
  );
};

export default V5SingleFileStage;
