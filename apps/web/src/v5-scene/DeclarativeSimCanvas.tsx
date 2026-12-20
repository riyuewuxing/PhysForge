import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import type { FormulaDisplayItem, InvariantReport, ParamRecord, ParamValue, PhysicsEvent, SimulationPlugin } from '@physforge/sim-sdk';
import {
  clientToWorld,
  computeSafeViewBox,
  createDefaultCamera2D,
  resetCameraPanZoom,
  resolveDeadZoneCamera2D,
  zoomCameraAt,
  type Camera2DState,
  type SafeViewportRect,
} from './Camera2D.js';
import { getV5ThemePalette, V5SvgDefs, type V5Theme } from './SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from './DeclarativeSceneRegistry.js';

export interface DeclarativeTelemetrySummary {
  t: number;
  observables: Record<string, number>;
  events: PhysicsEvent[];
  invariants: InvariantReport[];
  formulaItems: FormulaDisplayItem[];
}

export interface DeclarativeSimCanvasProps {
  plugin: SimulationPlugin<ParamRecord, unknown>;
  scene: DeclarativeSceneDefinition<ParamRecord, unknown>;
  params: ParamRecord;
  activeLayers: readonly string[];
  isPlaying: boolean;
  playbackSpeed: number;
  poeMasked: boolean;
  theme: V5Theme;
  autoFbdEnabled: boolean;
  oscilloscopeCollapsed: boolean;
  presentationMode: boolean;
  rightSidebarOpen: boolean;
  resetViewNonce: number;
  resetNonce: number;
  stepOnceNonce: number;
  onToggleOscilloscope: () => void;
  onUpdateParamsBatch: (patch: Record<string, ParamValue>, label?: string) => void;
  onTelemetryUpdate: (summary: DeclarativeTelemetrySummary) => void;
}

const FIXED_DT = 1 / 240;
const MAX_FRAME_DT = 0.05;
const MAX_SCOPE_SAMPLES = 240;

interface ScopeSample {
  readonly t: number;
  readonly values: Record<string, number>;
}

export const DeclarativeSimCanvas: React.FC<DeclarativeSimCanvasProps> = ({
  plugin,
  scene,
  params,
  activeLayers,
  isPlaying,
  playbackSpeed,
  poeMasked,
  theme,
  autoFbdEnabled,
  oscilloscopeCollapsed,
  presentationMode,
  rightSidebarOpen,
  resetViewNonce,
  resetNonce,
  stepOnceNonce,
  onToggleOscilloscope,
  onUpdateParamsBatch,
  onTelemetryUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState({ width: 1280, height: 720 });

  const initialStateRef = useRef<unknown>(null);
  const simStateRef = useRef<unknown>(null);
  const accRef = useRef(0);
  const eventsRef = useRef<PhysicsEvent[]>([]);
  const lastStepNonceRef = useRef(stepOnceNonce);
  const lastResetNonceRef = useRef(resetNonce);
  const lastTelemetryEmitRef = useRef(-Infinity);
  const scopeSamplesRef = useRef<ScopeSample[]>([]);
  const panDragRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);

  const [renderTick, setRenderTick] = useState(0);
  const [camera, setCamera] = useState<Camera2DState>(() => createDefaultCamera2D(scene.defaultBounds(params)));

  // Synchronize simulation state when plugin/resetNonce/params change
  const latestParamsRef = useRef(params);
  const latestPluginRef = useRef(plugin);
  const latestSceneRef = useRef(scene);
  const latestPlayingRef = useRef(isPlaying);
  const latestSpeedRef = useRef(playbackSpeed);
  const latestOnTelemetryRef = useRef(onTelemetryUpdate);
  latestParamsRef.current = params;
  latestPluginRef.current = plugin;
  latestSceneRef.current = scene;
  latestPlayingRef.current = isPlaying;
  latestSpeedRef.current = playbackSpeed;
  latestOnTelemetryRef.current = onTelemetryUpdate;

  const publishTelemetry = useCallback((force = false) => {
    const now = performance.now();
    if (!force && now - lastTelemetryEmitRef.current < 66) return;
    lastTelemetryEmitRef.current = now;
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    const st = simStateRef.current;
    if (st === null) return;
    const observables = p.engine.computeObservables(st, pm);
    const tVal = (st as { t?: number }).t ?? 0;
    const invariants = p.engine.checkInvariants ? p.engine.checkInvariants(st, initialStateRef.current ?? st, pm) : [];
    const formulaItems = p.formatFormulas ? p.formatFormulas(st, pm) : [];
    latestOnTelemetryRef.current({
      t: Number.isFinite(tVal) ? tVal : 0,
      observables,
      events: eventsRef.current.slice(-12),
      invariants,
      formulaItems,
    });
  }, []);

  const resetSimulation = useCallback(() => {
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    const s0 = p.engine.createInitialState(pm);
    initialStateRef.current = s0;
    simStateRef.current = s0;
    accRef.current = 0;
    eventsRef.current = [];
    scopeSamplesRef.current = [{ t: 0, values: p.engine.computeObservables(s0, pm) }];
    setCamera(createDefaultCamera2D(latestSceneRef.current.defaultBounds(pm)));
    setRenderTick((n) => n + 1);
    publishTelemetry(true);
  }, [publishTelemetry]);

  // Reset on mount, plugin switch, param change, or explicit resetNonce change
  const paramKey = useMemo(() => JSON.stringify(params), [params]);
  useEffect(() => {
    resetSimulation();
  }, [plugin.meta.id, paramKey, resetSimulation]);

  useEffect(() => {
    if (resetNonce !== lastResetNonceRef.current) {
      lastResetNonceRef.current = resetNonce;
      resetSimulation();
    }
  }, [resetNonce, resetSimulation]);

  useEffect(() => {
    setCamera(createDefaultCamera2D(scene.defaultBounds(latestParamsRef.current)));
  }, [resetViewNonce, scene]);

  // Single physics step helper
  useEffect(() => {
    if (stepOnceNonce === lastStepNonceRef.current) return;
    lastStepNonceRef.current = stepOnceNonce;
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    if (simStateRef.current === null) return;
    const res = p.engine.step(simStateRef.current, pm, 1 / 60);
    simStateRef.current = res.nextState;
    if (res.events.length > 0) eventsRef.current = [...eventsRef.current, ...res.events];
    const tVal = (res.nextState as { t?: number }).t ?? 0;
    const obs = p.engine.computeObservables(res.nextState, pm);
    scopeSamplesRef.current = [...scopeSamplesRef.current.slice(-MAX_SCOPE_SAMPLES + 1), { t: tVal, values: obs }];
    setRenderTick((n) => n + 1);
    publishTelemetry(true);
  }, [stepOnceNonce, publishTelemetry]);

  // Track container dimensions
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 10 && rect.height > 10) {
        setSize({ width: rect.width, height: rect.height });
      }
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Safe unobstructed viewport rectangle (respects 272px right panel & bottom scope dock)
  const safeRect: SafeViewportRect = useMemo(() => {
    const right = !presentationMode && rightSidebarOpen && size.width >= 960 ? size.width - 304 : size.width - 28;
    const bottom = !presentationMode && !oscilloscopeCollapsed && size.height >= 560 ? size.height - 178 : size.height - 32;
    return {
      left: 36,
      right: Math.max(180, right),
      top: presentationMode ? 88 : 28,
      bottom: Math.max(180, bottom),
    };
  }, [size.width, size.height, presentationMode, rightSidebarOpen, oscilloscopeCollapsed]);

  const baseBounds = useMemo(() => scene.defaultBounds(params), [scene, params]);
  const dynamicBounds =
    simStateRef.current !== null ? scene.getDynamicBounds?.(simStateRef.current, params) ?? null : null;
  const effectiveBounds = dynamicBounds ?? baseBounds;
  const effectiveCamera = dynamicBounds
    ? {
        ...camera,
        centerX: (dynamicBounds.minX + dynamicBounds.maxX) * 0.5,
        centerY: (dynamicBounds.minY + dynamicBounds.maxY) * 0.5,
      }
    : camera;
  const viewBox = useMemo(
    () => computeSafeViewBox(effectiveCamera, size.width, size.height, safeRect, effectiveBounds),
    [
      effectiveCamera.centerX,
      effectiveCamera.centerY,
      effectiveCamera.panX,
      effectiveCamera.panY,
      effectiveCamera.zoom,
      effectiveCamera.spanY,
      size.width,
      size.height,
      safeRect,
      effectiveBounds.minX,
      effectiveBounds.maxX,
      effectiveBounds.minY,
      effectiveBounds.maxY,
    ]
  );

  // Main 240Hz fixed-timestep accumulator loop
  useEffect(() => {
    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const rawDt = Math.min(MAX_FRAME_DT, Math.max(0, (now - lastNow) / 1000));
      lastNow = now;

      if (latestPlayingRef.current && simStateRef.current !== null) {
        accRef.current += rawDt * Math.max(0.05, latestSpeedRef.current);
        let stepped = false;
        const p = latestPluginRef.current;
        const pm = latestParamsRef.current;
        let subSteps = 0;
        while (accRef.current >= FIXED_DT && subSteps < 32) {
          const res = p.engine.step(simStateRef.current, pm, FIXED_DT);
          simStateRef.current = res.nextState;
          if (res.events.length > 0) eventsRef.current = [...eventsRef.current, ...res.events];
          accRef.current -= FIXED_DT;
          stepped = true;
          subSteps++;
          if (res.halt) {
            accRef.current = 0;
            break;
          }
        }
        if (stepped) {
          const st = simStateRef.current;
          const tVal = (st as { t?: number }).t ?? 0;
          const obs = p.engine.computeObservables(st, pm);
          const lastSample = scopeSamplesRef.current[scopeSamplesRef.current.length - 1];
          if (!lastSample || tVal - lastSample.t >= 0.025) {
            scopeSamplesRef.current = [...scopeSamplesRef.current.slice(-MAX_SCOPE_SAMPLES + 1), { t: tVal, values: obs }];
          }
          // Dead-zone follow camera (only when scene defines a tracked body)
          const target = latestSceneRef.current.getFollowTarget?.(st, pm);
          if (target) {
            setCamera((prev) => {
              const vb = computeSafeViewBox(prev, size.width, size.height, safeRect, latestSceneRef.current.defaultBounds(pm));
              const next = resolveDeadZoneCamera2D(
                { x: prev.centerX, y: prev.centerY },
                target,
                { visibleWidth: vb.width, visibleHeight: vb.height, deadZoneRatioX: 0.28, deadZoneRatioY: 0.28 }
              );
              if (!next.isFollowing && !prev.isFollowing) return prev;
              return { ...prev, centerX: next.center.x, centerY: next.center.y, isFollowing: next.isFollowing };
            });
          }
          setRenderTick((n) => n + 1);
          publishTelemetry(false);
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(rafId);
  }, [publishTelemetry, safeRect, size.height, size.width]);

  const handleClientToWorld = useCallback(
    (clientX: number, clientY: number) => {
      if (!svgRef.current) return { x: 0, y: 0 };
      return clientToWorld(clientX, clientY, svgRef.current, viewBox);
    },
    [viewBox]
  );

  const handleTriggerAction = useCallback(
    (actionId: string) => {
      if (actionId === 'cut' || actionId === 'toggle-cut') {
        const cur = Boolean(latestParamsRef.current.isCut);
        onUpdateParamsBatch({ isCut: !cur }, cur ? '恢复连接' : '剪断瞬间');
      } else if (actionId === 'reset') {
        resetSimulation();
      }
    },
    [onUpdateParamsBatch, resetSimulation]
  );

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    const pivot = handleClientToWorld(e.clientX, e.clientY);
    setCamera((prev) => zoomCameraAt(prev, factor, pivot, { x: prev.centerX + prev.panX, y: prev.centerY + prev.panY }));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    panDragRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    setCamera((prev) => ({
      ...prev,
      panX: prev.panX - dx / Math.max(1e-4, viewBox.pixelsPerUnit),
      panY: prev.panY + dy / Math.max(1e-4, viewBox.pixelsPerUnit),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // already released
      }
    }
  };

  const palette = getV5ThemePalette(theme);
  const activeLayerSet = useMemo(() => new Set(activeLayers), [activeLayers]);
  const currentState = simStateRef.current;
  const simTime = (currentState as { t?: number } | null)?.t ?? 0;
  const channels = plugin.telemetryChannels.slice(0, 3);
  const samples = scopeSamplesRef.current;
  const idPrefix = `v5-${plugin.meta.id.replace(/[^a-z0-9-]/gi, '')}`;

  // Suppress unused warning; renderTick intentionally forces fresh SVG output on physics ticks
  void renderTick;

  return (
    <div
      ref={containerRef}
      data-testid="declarative-svg-stage"
      data-model-id={plugin.meta.id}
      data-sim-time={simTime.toFixed(4)}
      className="relative flex min-h-0 flex-1 overflow-hidden select-none"
      style={{ backgroundColor: palette.bg }}
    >
      <svg
        ref={svgRef}
        data-testid="v5-svg-canvas"
        viewBox={`${viewBox.minX} ${viewBox.minY} ${viewBox.width} ${viewBox.height}`}
        preserveAspectRatio="none"
        className="h-full w-full touch-none"
        style={{ cursor: panDragRef.current ? 'grabbing' : 'default' }}
        onWheel={handleWheel}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
      >
        <V5SvgDefs idPrefix={idPrefix} palette={palette} />
        {currentState !== null &&
          scene.renderScene({
            state: currentState,
            params,
            theme,
            activeLayers: activeLayerSet,
            autoFbdEnabled,
            poeMasked,
            viewBox,
            clientToWorld: handleClientToWorld,
            onUpdateParams: (patch) => onUpdateParamsBatch(patch),
            onTriggerAction: handleTriggerAction,
          })}
      </svg>

      {/* V5 declarative badge */}
      <div
        className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-md"
        style={{
          borderColor: palette.badgeBorder,
          backgroundColor: palette.labelBg,
          color: palette.muted,
        }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
        <span>V5 矢量 SVG 引擎</span>
        {camera.isFollowing && <span className="text-sky-400">· 自动跟拍中</span>}
      </div>

      {/* Bottom-left compact camera controls */}
      {!presentationMode && (
        <div
          className="absolute bottom-4 left-4 z-20 flex items-center gap-1 rounded-xl border p-1 shadow-lg backdrop-blur-xl"
          style={{
            borderColor: palette.badgeBorder,
            backgroundColor: palette.labelBg,
            color: palette.ink,
          }}
        >
          <button
            type="button"
            aria-label="放大视图"
            onClick={() => setCamera((p) => ({ ...p, zoom: Math.min(8, p.zoom * 1.2) }))}
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <ZoomIn className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            aria-label="缩小视图"
            onClick={() => setCamera((p) => ({ ...p, zoom: Math.max(0.25, p.zoom / 1.2) }))}
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10 cursor-pointer"
          >
            <ZoomOut className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            data-testid="btn-v5-reset-view"
            aria-label="重置视图"
            onClick={() => setCamera((p) => resetCameraPanZoom(createDefaultCamera2D(baseBounds)) ?? p)}
            className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-mono hover:bg-white/10 cursor-pointer"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{Math.round(camera.zoom * 100)}%</span>
          </button>
        </div>
      )}

      {/* Compact inline SVG oscilloscope dock (keeps exact data-testid="floating-scope-dock") */}
      {!presentationMode && channels.length > 0 && (
        <div
          data-testid="floating-scope-dock"
          className="absolute bottom-3 left-1/2 z-20 -translate-x-1/2 overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl"
          style={{
            borderColor: palette.badgeBorder,
            backgroundColor: theme === 'projector' ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.86)',
            color: palette.ink,
            width: oscilloscopeCollapsed ? 'auto' : 'min(480px, calc(100vw - 380px))',
          }}
        >
          <button
            type="button"
            onClick={onToggleOscilloscope}
            className="flex w-full items-center justify-between gap-3 px-3 py-1.5 text-[11px] font-semibold hover:bg-white/5 cursor-pointer"
          >
            <span className="flex flex-wrap items-center gap-2">
              <span className="opacity-70">示波器</span>
              {channels.map((ch) => {
                const v = samples[samples.length - 1]?.values[ch.key];
                return (
                  <span key={ch.key} className="inline-flex items-center gap-1 font-mono text-[10px]">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ch.color }} />
                    <span>{ch.label}:</span>
                    <span style={{ color: ch.color }}>{Number.isFinite(v) ? v!.toFixed(2) : '--'}</span>
                  </span>
                );
              })}
            </span>
            <span className="shrink-0 whitespace-nowrap opacity-60">{oscilloscopeCollapsed ? '展开' : '收起'}</span>
          </button>

          {!oscilloscopeCollapsed && (
            <div className="px-3 pb-2">
              <svg viewBox="0 0 420 92" className="h-[92px] w-full">
                {(() => {
                  const tMax = Math.max(2, samples[samples.length - 1]?.t ?? 0);
                  const tMin = Math.max(0, tMax - 8);
                  const allVals: number[] = [];
                  for (const s of samples) {
                    if (s.t < tMin) continue;
                    for (const ch of channels) {
                      const v = s.values[ch.key];
                      if (Number.isFinite(v)) allVals.push(v!);
                    }
                  }
                  const rawMin = allVals.length ? Math.min(...allVals, 0) : -1;
                  const rawMax = allVals.length ? Math.max(...allVals, 1) : 1;
                  const span = Math.max(0.5, rawMax - rawMin);
                  const yMin = rawMin - span * 0.1;
                  const yMax = rawMax + span * 0.1;
                  const xOf = (t: number) => 28 + ((t - tMin) / Math.max(0.1, tMax - tMin)) * 384;
                  const yOf = (v: number) => 80 - ((v - yMin) / Math.max(0.1, yMax - yMin)) * 68;
                  const zeroY = yOf(0);
                  return (
                    <>
                      <line x1={28} y1={12} x2={412} y2={12} stroke={palette.grid} strokeWidth={1} />
                      <line x1={28} y1={zeroY} x2={412} y2={zeroY} stroke={palette.axis} strokeWidth={1} strokeDasharray="3 3" />
                      <line x1={28} y1={80} x2={412} y2={80} stroke={palette.grid} strokeWidth={1} />
                      <text x={24} y={15} textAnchor="end" fontSize={8.5} fill={palette.muted}>{yMax.toFixed(1)}</text>
                      <text x={24} y={82} textAnchor="end" fontSize={8.5} fill={palette.muted}>{yMin.toFixed(1)}</text>
                      <text x={28} y={90} fontSize={8.5} fill={palette.muted}>{tMin.toFixed(1)}s</text>
                      <text x={412} y={90} textAnchor="end" fontSize={8.5} fill={palette.muted}>{tMax.toFixed(1)}s</text>
                      {channels.map((ch) => {
                        const pts = samples
                          .filter((s) => s.t >= tMin && Number.isFinite(s.values[ch.key]))
                          .map((s) => `${xOf(s.t).toFixed(1)},${yOf(s.values[ch.key]!).toFixed(1)}`)
                          .join(' ');
                        if (!pts) return null;
                        return <polyline key={ch.key} points={pts} fill="none" stroke={ch.color} strokeWidth={1.8} />;
                      })}
                    </>
                  );
                })()}
              </svg>
            </div>
          )}
        </div>
      )}

      {/* POE prediction mask */}
      {poeMasked && (
        <div
          data-testid="poe-mask-overlay"
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center bg-slate-950/65 backdrop-blur-sm"
        >
          <div className="rounded-2xl border border-amber-400/50 bg-slate-900/95 px-6 py-4 text-center shadow-2xl">
            <div className="text-sm font-semibold text-amber-300">POE 预测遮罩已开启</div>
            <div className="mt-1 text-xs text-slate-300">请先让学生预测临界突变或运动结果，再点击揭示！</div>
          </div>
        </div>
      )}
    </div>
  );
};

export default DeclarativeSimCanvas;
