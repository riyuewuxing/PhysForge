import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, ZoomIn, ZoomOut } from 'lucide-react';
import {
  advancePhysicalTime,
  PHYSICS_DT,
  retainSample,
  settleFrame,
  SINGLE_STEP_QUANTA,
  visibleControlHandles,
  withDisplayTail,
  type ControlHandle,
  type FormulaDisplayItem,
  type InvariantReport,
  type ParamRecord,
  type ParamValue,
  type PhysicsEvent,
  type ScopedActionCommand,
  type SimulationPlugin,
  type SimulationPluginV2,
  type TelemetryChannelSpec,
} from '@physforge/sim-sdk';
import {
  clientToWorld,
  computeSafeViewBox,
  createDefaultCamera2D,
  resetCameraPanZoom,
  resolveDeadZoneCamera2D,
  toSvgPoint,
  zoomCameraAt,
  type Camera2DState,
  type SafeViewportRect,
} from './Camera2D.js';
import { getV5ThemePalette, V5SvgDefs, type V5Theme } from './SvgPrimitives.js';
import type { DeclarativeSceneDefinition } from './DeclarativeSceneRegistry.js';
import { createVectorFrames } from './vectorFrames.js';
import {
  formatScopeUnitLabel,
  getActiveScopeUnits,
  normalizeChannelUnit,
  pickDefaultScopeKeys,
  resolveScopeAxis,
  sanitizeSelectedScopeKeys,
  toggleScopeChannel,
} from './scopeModel.js';

export interface DeclarativeTelemetrySummary {
  t: number;
  observables: Record<string, number>;
  events: PhysicsEvent[];
  invariants: InvariantReport[];
  formulaItems: FormulaDisplayItem[];
}

export type PauseReason = 'terminal' | 'predicate' | 'no-advance';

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
  paramContextEpoch?: number;
  stepOnceNonce: number;
  actionCommand?: ScopedActionCommand | null;
  onRequestPause?: (reason: PauseReason) => void;
  onToggleOscilloscope: () => void;
  onUpdateParamsBatch: (patch: Record<string, ParamValue>, label?: string) => void;
  onTelemetryUpdate: (summary: DeclarativeTelemetrySummary) => void;
}

const SAMPLE_INTERVAL = 1 / 60;
const MAX_SCOPE_SAMPLES = 720;

interface ScopeSample {
  readonly t: number;
  readonly state: unknown;
  readonly observables: Record<string, number>;
}

type MotionProps = Pick<DeclarativeSimCanvasProps,
  'plugin' | 'scene' | 'params' | 'isPlaying' | 'theme' | 'activeLayers' | 'autoFbdEnabled' | 'poeMasked' |
  'presentationMode' | 'onUpdateParamsBatch'
> & {
  frames: ReturnType<typeof createVectorFrames>;
  stateRef: React.RefObject<unknown>;
  svgRef: React.RefObject<SVGSVGElement | null>;
  camera: Camera2DState;
  size: { width: number; height: number };
  safeRect: SafeViewportRect;
  projection: React.RefObject<ReturnType<typeof computeSafeViewBox> | null>;
  onAction: (id: string) => void;
  onStartHandleDrag: (e: React.PointerEvent<SVGGElement>, handle: ControlHandle, vb: { minX: number; minY: number; width: number; height: number }) => void;
};

// Keep SVG definitions, pointer capture, camera controls, scope history and the
// workbench outside the high-frequency subscription. Both hosts use this layer.
const MotionLayer = React.memo(function MotionLayer({
  frames, stateRef, svgRef, plugin, scene, params, isPlaying, camera, size, safeRect, projection,
  theme, activeLayers, autoFbdEnabled, poeMasked, presentationMode, onUpdateParamsBatch, onAction,
  onStartHandleDrag,
}: MotionProps) {
  React.useSyncExternalStore(frames.subscribe, frames.read, frames.read);
  const state = stateRef.current;
  const layers = useMemo(() => new Set(activeLayers), [activeLayers]);
  const base = useMemo(() => scene.defaultBounds(params), [scene, params]);
  const fit = state === null ? null : scene.getDynamicBounds?.(state, params);
  const viewBox = computeSafeViewBox(fit ? {
    ...camera,
    centerX: (fit.minX + fit.maxX) / 2,
    centerY: (fit.minY + fit.maxY) / 2,
  } : camera, size.width, size.height, safeRect, fit ?? base);
  const { minX, minY, width, height, pixelsPerUnit } = viewBox;
  React.useLayoutEffect(() => {
    projection.current = { minX, minY, width, height, pixelsPerUnit };
    svgRef.current?.setAttribute('viewBox', [minX, minY, width, height].join(' '));
  }, [projection, svgRef, minX, minY, width, height, pixelsPerUnit]);
  if (state === null) return null;
  const v2 = plugin as SimulationPluginV2<ParamRecord, unknown>;
  const interactiveHandles = !poeMasked && !isPlaying && v2.getControlHandles
    ? visibleControlHandles(v2.getControlHandles(state, params), layers).filter((h) => h.showWhenIdle !== false)
    : [];
  return (
    <>
      {scene.renderScene({
        state, params, theme, activeLayers: layers, autoFbdEnabled, poeMasked, presentationMode, viewBox,
        clientToWorld: (x, y) => svgRef.current
          ? clientToWorld(x, y, svgRef.current, viewBox)
          : { x: 0, y: 0 },
        onUpdateParams: onUpdateParamsBatch,
        onTriggerAction: onAction,
      })}
      {interactiveHandles.length > 0 && (
        <g data-testid="v5-control-handles">
          {interactiveHandles.map((h) => {
            const pt = toSvgPoint(h.position);
            const hitR = 14 / Math.max(1e-3, pixelsPerUnit);
            const ringR = 5 / Math.max(1e-3, pixelsPerUnit);
            const strokeW = 1.8 / Math.max(1e-3, pixelsPerUnit);
            const strokeColor = h.color ?? (theme === 'projector' ? '#0369a1' : '#38bdf8');
            const fillColor = theme === 'projector' ? 'rgba(255,255,255,0.88)' : 'rgba(15,23,42,0.88)';
            return (
              <g
                key={h.id}
                data-testid={`v5-handle-${h.id}`}
                data-handle-id={h.id}
                role="button"
                aria-label={h.label}
                style={{ cursor: 'grab' }}
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  onStartHandleDrag(e, h, { minX, minY, width, height });
                }}
              >
                <title>{h.label}</title>
                <circle cx={pt.x} cy={pt.y} r={hitR} fill="transparent" />
                <circle cx={pt.x} cy={pt.y} r={ringR} fill={fillColor} stroke={strokeColor} strokeWidth={strokeW} />
              </g>
            );
          })}
        </g>
      )}
    </>
  );
});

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
  paramContextEpoch,
  stepOnceNonce,
  actionCommand,
  onRequestPause,
  onToggleOscilloscope,
  onUpdateParamsBatch,
  onTelemetryUpdate,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const scopeDockRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 1280, height: 720 });
  const [scopeDockHeight, setScopeDockHeight] = useState(0);

  const initialStateRef = useRef<unknown>(null);
  const simStateRef = useRef<unknown>(null);
  const simTimeRef = useRef(0);
  const carryRef = useRef(0);
  const lastRecordedRef = useRef(0);
  const tailSampleRef = useRef<ScopeSample | undefined>(undefined);
  const eventsRef = useRef<PhysicsEvent[]>([]);
  const lastStepNonceRef = useRef(stepOnceNonce);
  const lastResetNonceRef = useRef(resetNonce);
  const lastActionNonceRef = useRef(actionCommand?.nonce ?? 0);
  const lastTelemetryEmitRef = useRef(-Infinity);
  const lastWallMsRef = useRef<number | null>(null);
  const wasPlayingRef = useRef(isPlaying);
  const scopeSamplesRef = useRef<ScopeSample[]>([]);
  const sessionEpochRef = useRef(0);
  const panDragRef = useRef<{ pointerId: number; lastX: number; lastY: number } | null>(null);
  const handleDragRef = useRef<{
    pointerId: number;
    handle: ControlHandle;
    frozenViewBox: { minX: number; minY: number; width: number; height: number };
  } | null>(null);

  const [frames] = useState(createVectorFrames);
  const projection = useRef<ReturnType<typeof computeSafeViewBox> | null>(null);
  const [, refreshInstruments] = React.useReducer((revision: number) => revision + 1, 0);
  const [scopeNotice, setScopeNotice] = useState<string | null>(null);
  const [camera, setCamera] = useState<Camera2DState>(() => createDefaultCamera2D(scene.defaultBounds(params)));

  const allChannels = useMemo<readonly TelemetryChannelSpec[]>(
    () => (plugin.getTelemetryChannels ? plugin.getTelemetryChannels(params) : plugin.telemetryChannels),
    [plugin, params]
  );

  const [selectedChannelKeys, setSelectedChannelKeys] = useState<string[]>(() =>
    pickDefaultScopeKeys(allChannels)
  );

  useEffect(() => {
    setSelectedChannelKeys((prev) => sanitizeSelectedScopeKeys(allChannels, prev));
    setScopeNotice(null);
  }, [plugin.meta.id, allChannels]);

  const activeChannels = useMemo(
    () => allChannels.filter((c) => selectedChannelKeys.includes(c.key)),
    [allChannels, selectedChannelKeys]
  );

  const activeUnits = useMemo(
    () => getActiveScopeUnits(allChannels, selectedChannelKeys),
    [allChannels, selectedChannelKeys]
  );

  // Latest refs for rAF loop (zero per-frame React dependency churn)
  const latestParamsRef = useRef(params);
  const latestPluginRef = useRef(plugin);
  const latestSceneRef = useRef(scene);
  const latestPlayingRef = useRef(isPlaying);
  const latestSpeedRef = useRef(playbackSpeed);
  const latestOnTelemetryRef = useRef(onTelemetryUpdate);
  const latestOnRequestPauseRef = useRef(onRequestPause);
  const latestSafeRectRef = useRef<SafeViewportRect>({ left: 36, right: 900, top: 28, bottom: 600 });
  const latestSizeRef = useRef(size);
  latestParamsRef.current = params;
  latestPluginRef.current = plugin;
  latestSceneRef.current = scene;
  latestPlayingRef.current = isPlaying;
  latestSpeedRef.current = playbackSpeed;
  latestOnTelemetryRef.current = onTelemetryUpdate;
  latestOnRequestPauseRef.current = onRequestPause;
  latestSizeRef.current = size;

  const publishTelemetry = useCallback((force = false, precomputedObs?: Record<string, number>) => {
    const now = performance.now();
    if (!force && now - lastTelemetryEmitRef.current < 66) return;
    lastTelemetryEmitRef.current = now;
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    const st = simStateRef.current;
    if (st === null) return;
    const observables = precomputedObs ?? p.engine.computeObservables(st, pm);
    const tVal = Number.isFinite(simTimeRef.current) ? simTimeRef.current : 0;
    const invariants = p.engine.checkInvariants ? p.engine.checkInvariants(st, initialStateRef.current ?? st, pm) : [];
    const formulaItems = p.formatFormulas ? p.formatFormulas(st, pm) : [];
    refreshInstruments();
    if (force) frames.publish(now, true);
    latestOnTelemetryRef.current({
      t: tVal,
      observables,
      events: eventsRef.current.slice(-16),
      invariants,
      formulaItems,
    });
  }, [frames]);

  const syncTailSample = useCallback((): Record<string, number> | undefined => {
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    const st = simStateRef.current;
    if (st === null) return undefined;
    const observables = p.engine.computeObservables(st, pm);
    const tVal = Number.isFinite(simTimeRef.current) ? simTimeRef.current : 0;
    // Update only the transient display tail so canvas, scope readout, curve tail, and
    // right-panel instruments share one exact snapshot without polluting archive samples.
    tailSampleRef.current = { t: tVal, state: st, observables };
    return observables;
  }, []);

  const resetSimulation = useCallback(() => {
    sessionEpochRef.current += 1;
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    const s0 = p.engine.createInitialState(pm);
    const obs0 = p.engine.computeObservables(s0, pm);
    const sample0: ScopeSample = { t: 0, state: s0, observables: obs0 };
    initialStateRef.current = s0;
    simStateRef.current = s0;
    simTimeRef.current = 0;
    carryRef.current = 0;
    lastRecordedRef.current = 0;
    lastWallMsRef.current = null;
    tailSampleRef.current = sample0;
    eventsRef.current = [];
    scopeSamplesRef.current = [sample0];
    setCamera(createDefaultCamera2D(latestSceneRef.current.defaultBounds(pm)));
    publishTelemetry(true);
  }, [publishTelemetry]);

  // Reset on mount, plugin switch, or explicit initial-parameter change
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

  // Rebase monotonic wall clock on pause/resume or tab visibility return (no background catch-up jump)
  // On pause, flush the exact live state to tail sample, SVG view, and right-panel instruments together.
  useEffect(() => {
    const pausedJustNow = wasPlayingRef.current && !isPlaying;
    wasPlayingRef.current = isPlaying;
    lastWallMsRef.current = null;
    carryRef.current = 0;
    if (pausedJustNow && simStateRef.current !== null) {
      const obs = syncTailSample();
      publishTelemetry(true, obs);
    }
    const onVis = () => {
      lastWallMsRef.current = null;
      carryRef.current = 0;
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, [isPlaying, playbackSpeed, publishTelemetry, syncTailSample]);

  // Runtime action dispatch (preserves t, position, velocity, and prior history)
  const applyRuntimeAction = useCallback(
    (actionId: string) => {
      const p = latestPluginRef.current;
      const pm = latestParamsRef.current;
      const st = simStateRef.current;
      if (st === null) return;
      if (actionId === 'reset') {
        resetSimulation();
        return;
      }
      if (p.applyAction) {
        const res = p.applyAction(st, pm, actionId);
        if (res.handled) {
          simStateRef.current = res.nextState;
          if (res.events.length > 0) eventsRef.current = [...eventsRef.current, ...res.events];
          const obs = p.engine.computeObservables(res.nextState, pm);
          const sample: ScopeSample = { t: simTimeRef.current, state: res.nextState, observables: obs };
          retainSample(scopeSamplesRef.current, sample, MAX_SCOPE_SAMPLES);
          tailSampleRef.current = sample;
          publishTelemetry(true, obs);
          return;
        }
      }
    },
    [publishTelemetry, resetSimulation]
  );

  useEffect(() => {
    if (!actionCommand || actionCommand.nonce === lastActionNonceRef.current) return;
    lastActionNonceRef.current = actionCommand.nonce;
    if (actionCommand.modelId !== undefined && actionCommand.modelId !== plugin.meta.id) return;
    if (actionCommand.epoch !== undefined && paramContextEpoch !== undefined && actionCommand.epoch !== paramContextEpoch) return;
    applyRuntimeAction(actionCommand.id);
  }, [actionCommand, applyRuntimeAction, plugin.meta.id, paramContextEpoch]);

  // Unified manual single-step: exactly SINGLE_STEP_QUANTA (4 * 1/240 s = 1/60 s)
  useEffect(() => {
    if (stepOnceNonce === lastStepNonceRef.current) return;
    lastStepNonceRef.current = stepOnceNonce;
    const p = latestPluginRef.current;
    const pm = latestParamsRef.current;
    if (simStateRef.current === null) return;

    const batch = advancePhysicalTime({
      engine: p.engine,
      params: pm,
      state: simStateRef.current,
      time: simTimeRef.current,
      quanta: SINGLE_STEP_QUANTA,
      lastRecorded: lastRecordedRef.current,
      interval: SAMPLE_INTERVAL,
      recordEnd: true,
      emit: (sample) => retainSample(scopeSamplesRef.current, sample, MAX_SCOPE_SAMPLES),
    });

    simStateRef.current = batch.state;
    simTimeRef.current = batch.time;
    lastRecordedRef.current = batch.lastRecorded;
    if (batch.events.length > 0) eventsRef.current = [...eventsRef.current, ...batch.events];
    const obs = syncTailSample();
    if (batch.reason !== null) {
      latestOnRequestPauseRef.current?.(batch.reason);
    }
    publishTelemetry(true, obs);
  }, [stepOnceNonce, publishTelemetry, syncTailSample]);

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

  // Track actual floating oscilloscope height so safeRect never lets the dock occlude the apparatus
  useEffect(() => {
    if (presentationMode || allChannels.length === 0) {
      setScopeDockHeight(0);
      return;
    }
    const el = scopeDockRef.current;
    if (!el) {
      setScopeDockHeight(0);
      return;
    }
    const measure = () => {
      const h = Math.ceil(el.getBoundingClientRect().height);
      setScopeDockHeight(h);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [presentationMode, oscilloscopeCollapsed, allChannels.length, scopeNotice]);

  // Safe unobstructed viewport rectangle (respects 272px right panel & measured bottom scope dock)
  const safeRect: SafeViewportRect = useMemo(() => {
    const right = !presentationMode && rightSidebarOpen && size.width >= 960 ? size.width - 304 : size.width - 28;
    const bottomReserve =
      !presentationMode && allChannels.length > 0
        ? oscilloscopeCollapsed
          ? Math.max(60, scopeDockHeight + 20)
          : Math.max(168, scopeDockHeight + 28)
        : 32;
    const bottom = !presentationMode && size.height >= 480 ? size.height - bottomReserve : size.height - 32;
    return {
      left: 36,
      right: Math.max(180, right),
      top: presentationMode ? 88 : 28,
      bottom: Math.max(180, bottom),
    };
  }, [size.width, size.height, presentationMode, rightSidebarOpen, oscilloscopeCollapsed, scopeDockHeight, allChannels.length]);
  latestSafeRectRef.current = safeRect;

  const baseBounds = useMemo(() => scene.defaultBounds(params), [scene, params]);

  // Unified physicalTimeline rAF loop — runs ONLY while playing (zero idle wakeups when paused).
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let cancelled = false;
    lastWallMsRef.current = null;

    const frame = (now: number) => {
      if (cancelled || !latestPlayingRef.current) return;
      if (document.hidden) {
        lastWallMsRef.current = null;
        carryRef.current = 0;
        rafId = window.requestAnimationFrame(frame);
        return;
      }
      const prevWall = lastWallMsRef.current;
      lastWallMsRef.current = now;

      if (simStateRef.current !== null && prevWall !== null) {
        const epochAtStart = sessionEpochRef.current;
        const speed = Math.max(0.05, Math.min(2, latestSpeedRef.current));
        const settled = settleFrame(
          prevWall,
          now,
          speed,
          carryRef.current,
          (quanta) => {
            if (cancelled || epochAtStart !== sessionEpochRef.current || simStateRef.current === null) return null;
            const p = latestPluginRef.current;
            const pm = latestParamsRef.current;
            const batch = advancePhysicalTime({
              engine: p.engine,
              params: pm,
              state: simStateRef.current,
              time: simTimeRef.current,
              quanta,
              lastRecorded: lastRecordedRef.current,
              interval: SAMPLE_INTERVAL,
              emit: (sample) => retainSample(scopeSamplesRef.current, sample, MAX_SCOPE_SAMPLES),
            });
            simStateRef.current = batch.state;
            simTimeRef.current = batch.time;
            lastRecordedRef.current = batch.lastRecorded;
            if (batch.tail) tailSampleRef.current = batch.tail;
            if (batch.events.length > 0) eventsRef.current = [...eventsRef.current, ...batch.events];
            return batch;
          },
          () => performance.now()
        );

        if (cancelled || epochAtStart !== sessionEpochRef.current) return;
        carryRef.current = settled.carry;

        if (settled.steps > 0 && simStateRef.current !== null) {
          const st = simStateRef.current;
          const pm = latestParamsRef.current;
          const curSize = latestSizeRef.current;
          const curSafe = latestSafeRectRef.current;
          const target = latestSceneRef.current.getFollowTarget?.(st, pm);
          if (target && now - lastTelemetryEmitRef.current >= 66) {
            setCamera((prev) => {
              const vb = computeSafeViewBox(prev, curSize.width, curSize.height, curSafe, latestSceneRef.current.defaultBounds(pm));
              const next = resolveDeadZoneCamera2D(
                { x: prev.centerX, y: prev.centerY },
                target,
                { visibleWidth: vb.width, visibleHeight: vb.height, deadZoneRatioX: 0.28, deadZoneRatioY: 0.28 }
              );
              if (!next.isFollowing && !prev.isFollowing) return prev;
              return { ...prev, centerX: next.center.x, centerY: next.center.y, isFollowing: next.isFollowing };
            });
          }
          const pausedReason = settled.result?.reason ?? null;
          if (containerRef.current) containerRef.current.dataset.simTime = simTimeRef.current.toFixed(4);
          if (!pausedReason) frames.publish(now);
          if (pausedReason || performance.now() - lastTelemetryEmitRef.current >= 66) {
            publishTelemetry(pausedReason !== null, syncTailSample());
          }
          if (pausedReason !== null) {
            latestOnRequestPauseRef.current?.(pausedReason);
            return;
          }
        }
      }

      rafId = window.requestAnimationFrame(frame);
    };

    rafId = window.requestAnimationFrame(frame);
    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [isPlaying, frames, publishTelemetry, syncTailSample]);

  const handleWheel = (e: React.WheelEvent<SVGSVGElement>) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    if (!projection.current) return;
    const pivot = clientToWorld(e.clientX, e.clientY, e.currentTarget, projection.current);
    setCamera((prev) => zoomCameraAt(prev, factor, pivot, { x: prev.centerX + prev.panX, y: prev.centerY + prev.panY }));
  };

  const handlePointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0 && e.button !== 1) return;
    panDragRef.current = { pointerId: e.pointerId, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleStartControlDrag = useCallback(
    (
      e: React.PointerEvent<SVGGElement>,
      handle: ControlHandle,
      vb: { minX: number; minY: number; width: number; height: number }
    ) => {
      if (poeMasked || isPlaying) return;
      handleDragRef.current = { pointerId: e.pointerId, handle, frozenViewBox: vb };
      try {
        svgRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // fallback if synthetic event has no active pointer
      }
    },
    [poeMasked, isPlaying]
  );

  const handlePointerMove = (e: React.PointerEvent<SVGSVGElement>) => {
    const hDrag = handleDragRef.current;
    if (hDrag && hDrag.pointerId === e.pointerId) {
      if (svgRef.current && !poeMasked && !isPlaying) {
        const worldPos = clientToWorld(e.clientX, e.clientY, svgRef.current, hDrag.frozenViewBox);
        const patch = hDrag.handle.onDrag(worldPos);
        if (patch && Object.keys(patch).length > 0) {
          onUpdateParamsBatch(patch, `拖拽手柄 ${hDrag.handle.label}`);
        }
      }
      return;
    }
    const drag = panDragRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    const dx = e.clientX - drag.lastX;
    const dy = e.clientY - drag.lastY;
    drag.lastX = e.clientX;
    drag.lastY = e.clientY;
    const viewBox = projection.current;
    if (!viewBox) return;
    setCamera((prev) => ({
      ...prev,
      panX: prev.panX - dx / Math.max(1e-4, viewBox.pixelsPerUnit),
      panY: prev.panY + dy / Math.max(1e-4, viewBox.pixelsPerUnit),
    }));
  };

  const handlePointerUp = (e: React.PointerEvent<SVGSVGElement>) => {
    if (handleDragRef.current?.pointerId === e.pointerId) {
      handleDragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // already released
      }
      return;
    }
    if (panDragRef.current?.pointerId === e.pointerId) {
      panDragRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // already released
      }
    }
  };

  const toggleChannel = (key: string) => {
    const result = toggleScopeChannel(allChannels, selectedChannelKeys, key);
    setSelectedChannelKeys(result.nextKeys);
    setScopeNotice(result.blockedReason);
  };

  const palette = getV5ThemePalette(theme);
  const currentState = simStateRef.current;
  const simTime = simTimeRef.current;
  const currentObservables = currentState !== null ? plugin.engine.computeObservables(currentState, params) : null;
  const liveTailSample: ScopeSample | undefined =
    currentState !== null && currentObservables !== null
      ? { t: simTime, state: currentState, observables: currentObservables }
      : tailSampleRef.current;
  const displaySamples = withDisplayTail(scopeSamplesRef.current, liveTailSample);
  const latestSample = displaySamples[displaySamples.length - 1];
  const idPrefix = `v5-${plugin.meta.id.replace(/[^a-z0-9-]/gi, '')}`;
  const scopeClipId = `${idPrefix}-scope-clip`;

  // Strictly enforce dual-axis unit grouping (max 2 distinct units)
  const primaryUnit = activeUnits[0] ?? '';
  const secondaryUnit = activeUnits[1] ?? null;

  return (
    <div
      ref={containerRef}
      data-testid="declarative-svg-stage"
      data-model-id={plugin.meta.id}
      data-sim-time={simTime.toFixed(4)}
      data-physics-dt={PHYSICS_DT.toFixed(6)}
      className="relative flex min-h-0 flex-1 overflow-hidden select-none"
      style={{ backgroundColor: palette.bg }}
    >
      <svg
        ref={svgRef}
        data-testid="v5-svg-canvas"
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
        <MotionLayer
          frames={frames} stateRef={simStateRef} svgRef={svgRef} projection={projection}
          plugin={plugin} scene={scene} params={params} isPlaying={isPlaying} camera={camera} size={size} safeRect={safeRect}
          theme={theme} activeLayers={activeLayers} autoFbdEnabled={autoFbdEnabled}
          poeMasked={poeMasked} presentationMode={presentationMode}
          onUpdateParamsBatch={onUpdateParamsBatch} onAction={applyRuntimeAction}
          onStartHandleDrag={handleStartControlDrag}
        />
      </svg>

      {/* Camera follow indicator only (student-facing engine version badge removed in V6) */}
      {camera.isFollowing && (
        <div
          className="pointer-events-none absolute left-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-md"
          style={{
            borderColor: palette.badgeBorder,
            backgroundColor: palette.labelBg,
            color: palette.muted,
          }}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-sky-400" />
          <span className="text-sky-400">自动跟拍中</span>
        </div>
      )}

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

      {/* Multi-channel unit-aware dual-axis oscilloscope dock (all channels selectable, max 2 distinct units) */}
      {!presentationMode && allChannels.length > 0 && (
        <div
          ref={scopeDockRef}
          data-testid="floating-scope-dock"
          data-collapsed={oscilloscopeCollapsed ? 'true' : 'false'}
          className={`pf-svg-scope-dock absolute bottom-3 left-1/2 z-20 -translate-x-1/2 overflow-hidden rounded-xl border shadow-2xl backdrop-blur-xl ${oscilloscopeCollapsed ? 'w-auto' : 'w-[min(640px,calc(100vw-380px))]'}`}
          style={{
            borderColor: palette.badgeBorder,
            backgroundColor: theme === 'projector' ? 'rgba(255,255,255,0.92)' : 'rgba(15,23,42,0.88)',
            color: palette.ink,
          }}
        >
          <button
            type="button"
            onClick={onToggleOscilloscope}
            className="flex w-full items-center justify-between gap-2 px-2 py-0.5 text-left text-[11px] font-semibold hover:bg-white/5 cursor-pointer"
          >
            <span className="pf-scope-readout-strip flex min-w-0 flex-1 flex-nowrap items-center gap-x-1.5 overflow-x-auto whitespace-nowrap">
              <span className="shrink-0 opacity-70">示波器</span>
              {activeChannels.slice(0, 4).map((ch) => {
                const v = currentObservables?.[ch.key] ?? latestSample?.observables[ch.key];
                const shortLabel = ch.label.includes(' ') ? ch.label.split(/\s+/).pop()! : ch.label;
                return (
                  <span key={ch.key} title={ch.label} className="inline-flex shrink-0 items-center gap-1 font-mono text-[10px]">
                    <span className="h-2 w-2 rounded-full" style={{ backgroundColor: ch.color }} />
                    <span>{shortLabel}:</span>
                    <span style={{ color: ch.color }}>
                      {Number.isFinite(v) ? `${v!.toFixed(2)}${ch.unit ? ` ${ch.unit}` : ''}` : '--'}
                    </span>
                  </span>
                );
              })}
            </span>
            <span className="shrink-0 whitespace-nowrap pl-1.5 pr-1 opacity-70">{oscilloscopeCollapsed ? '展开' : '收起'}</span>
          </button>

          {!oscilloscopeCollapsed && (
            <div className="px-2 pb-1">
              {/* All declared telemetry channels selectable; third distinct unit is explicitly blocked */}
              {allChannels.length > 1 && (
                <div className="mb-1 flex flex-nowrap items-center gap-0.5 overflow-x-auto whitespace-nowrap pb-0.5" data-testid="scope-channel-picker">
                  {allChannels.map((ch) => {
                    const selected = selectedChannelKeys.includes(ch.key);
                    const chUnit = normalizeChannelUnit(ch.unit);
                    const axisFullBlocked = !selected && activeUnits.length >= 2 && !activeUnits.includes(chUnit);
                    return (
                      <button
                        key={ch.key}
                        type="button"
                        data-testid={`scope-ch-${ch.key}`}
                        aria-pressed={selected}
                        data-axis-blocked={axisFullBlocked ? 'true' : undefined}
                        title={ch.label}
                        onClick={() => toggleChannel(ch.key)}
                        className="inline-flex shrink-0 cursor-pointer items-center gap-0.5 rounded-md border px-1 py-0.5 text-[10px] font-mono leading-tight transition"
                        style={{
                          borderColor: selected ? ch.color : palette.grid,
                          backgroundColor: selected ? `${ch.color}22` : 'transparent',
                          opacity: selected ? 1 : axisFullBlocked ? 0.42 : 0.72,
                        }}
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: ch.color }} />
                        <span>{ch.label}</span>
                        {ch.unit && <span className="opacity-70">({ch.unit})</span>}
                      </button>
                    );
                  })}
                </div>
              )}

              {scopeNotice && (
                <div
                  role="alert"
                  data-testid="scope-axis-notice"
                  className="mb-1 rounded-md border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-300"
                >
                  {scopeNotice}
                </div>
              )}

              <svg viewBox="0 -2 460 80" className="h-[78px] w-full">
                {(() => {
                  const tMax = Math.max(2, latestSample?.t ?? 0);
                  const tMin = Math.max(0, tMax - 8);
                  const rangeForUnit = (unit: string | null) => {
                    if (unit === null) return { yMin: -1, yMax: 1 };
                    const vals: number[] = [];
                    const chs = activeChannels.filter((c) => normalizeChannelUnit(c.unit) === unit);
                    for (const s of displaySamples) {
                      if (s.t < tMin) continue;
                      for (const ch of chs) {
                        const v = s.observables[ch.key];
                        if (Number.isFinite(v)) vals.push(v!);
                      }
                    }
                    const rawMin = vals.length ? Math.min(...vals, 0) : -1;
                    const rawMax = vals.length ? Math.max(...vals, 1) : 1;
                    const span = Math.max(0.5, rawMax - rawMin);
                    return { yMin: rawMin - span * 0.1, yMax: rawMax + span * 0.1 };
                  };

                  const leftRange = rangeForUnit(primaryUnit);
                  const rightRange = secondaryUnit ? rangeForUnit(secondaryUnit) : leftRange;
                  const plotLeft = 36;
                  const plotTop = 12;
                  const plotBottom = 64;
                  const plotHeight = plotBottom - plotTop;
                  const plotRight = secondaryUnit ? 416 : 448;
                  const xOf = (t: number) => plotLeft + ((t - tMin) / Math.max(0.1, tMax - tMin)) * (plotRight - plotLeft);
                  const yOf = (v: number, r: { yMin: number; yMax: number }) =>
                    plotBottom - ((v - r.yMin) / Math.max(0.1, r.yMax - r.yMin)) * plotHeight;
                  const zeroY = Math.max(plotTop, Math.min(plotBottom, yOf(0, leftRange)));

                  return (
                    <>
                      <defs>
                        <clipPath id={scopeClipId}>
                          <rect x={plotLeft} y={plotTop} width={plotRight - plotLeft} height={plotHeight} />
                        </clipPath>
                      </defs>
                      <line x1={plotLeft} y1={plotTop} x2={plotRight} y2={plotTop} stroke={palette.grid} strokeWidth={1} />
                      <line x1={plotLeft} y1={zeroY} x2={plotRight} y2={zeroY} stroke={palette.axis} strokeWidth={1} strokeDasharray="3 3" />
                      <line x1={plotLeft} y1={plotBottom} x2={plotRight} y2={plotBottom} stroke={palette.grid} strokeWidth={1} />
                      <text x={32} y={plotTop + 3} textAnchor="end" fontSize={8.5} fill={palette.muted}>{leftRange.yMax.toFixed(1)}</text>
                      <text x={32} y={plotBottom + 2} textAnchor="end" fontSize={8.5} fill={palette.muted}>{leftRange.yMin.toFixed(1)}</text>
                      <text x={plotLeft} y={75} fontSize={8.5} fill={palette.muted}>{tMin.toFixed(1)}s</text>
                      <text x={plotLeft} y={9} fontSize={8} fill={palette.muted}>左轴: {formatScopeUnitLabel(primaryUnit)}</text>
                      {secondaryUnit && (
                        <>
                          <text x={plotRight + 4} y={plotTop + 3} fontSize={8.5} fill={palette.muted}>{rightRange.yMax.toFixed(1)}</text>
                          <text x={plotRight + 4} y={plotBottom + 2} fontSize={8.5} fill={palette.muted}>{rightRange.yMin.toFixed(1)}</text>
                          <text x={plotRight} y={9} textAnchor="end" fontSize={8} fill={palette.muted}>右轴: {formatScopeUnitLabel(secondaryUnit)}</text>
                        </>
                      )}
                      <text x={plotRight} y={75} textAnchor="end" fontSize={8.5} fill={palette.muted}>{tMax.toFixed(1)}s</text>
                      <g clipPath={`url(#${scopeClipId})`}>
                        {activeChannels.map((ch) => {
                          const axis = resolveScopeAxis(ch.unit, activeUnits);
                          const r = axis === 'right' ? rightRange : leftRange;
                          const pts = displaySamples
                            .filter((s) => s.t >= tMin && Number.isFinite(s.observables[ch.key]))
                            .map((s) => `${xOf(s.t).toFixed(1)},${yOf(s.observables[ch.key]!, r).toFixed(1)}`)
                            .join(' ');
                          if (!pts) return null;
                          return <polyline key={ch.key} data-axis={axis} data-unit={normalizeChannelUnit(ch.unit)} points={pts} fill="none" stroke={ch.color} strokeWidth={1.8} />;
                        })}
                      </g>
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
