import { usePresentationSurface } from './presentation/usePresentationSurface.js';
import { clockLockedFor } from './stage/clockPolicy.js';
import { useShallow } from 'zustand/react/shallow';
import type { TelemetrySummary } from './store/useClassroomStore.js';
import { isStockS02Story } from './presentation/storyCamera.js';
import React, { Suspense, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  BookOpen,
  Bot,
  ChevronDown,
  Compass,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Info,
  Maximize2,
  Minimize2,
  MoveDiagonal2,
  Pause,
  PenTool,
  Play,
  Redo2,
  RotateCcw,
  Ruler,
  Search,
  Sparkles,
  StepForward,
  SunMoon,
  Undo2,
  Wrench,
} from 'lucide-react';
import { isSimulationPluginV3, selectLiveFormulas, type ParamRecord, type SceneDSL, type SimulationPluginV2 } from '@physforge/sim-sdk';
import { resolveCanonicalModelId } from '@physforge/simulations/catalog';
import { getStoryDecks, resolvePresentationHotkey, useClassroomStore } from './store/useClassroomStore.js';
import type { IntentEvidenceDocumentV1 } from '@physforge/workspace-vault';
import type { StoryCameraCapture } from './presentation/storyCamera.js';
import { SimulationStage, type RecordedTelemetryFrame, type StoryNavigation } from './components/SimulationStage.js';
import { isDeclarativeSvgModel } from './v5-scene/declarativeIds.js';
import { getExperimentById, resolveStartupRoute } from './experiments/experimentCatalog.js';
import { ExperimentBanner } from './experiments/ExperimentBanner.js';
import type { CatalogSourceFilter } from './components/catalogModel.js';
import { LeftCatalogSidebar } from './components/LeftCatalogSidebar.js';
import { RightControlPanel } from './components/RightControlPanel.js';
import type { MeasureToolKind } from './stage/RulerToolboxOverlay.js';
import { KatexFormulaCard, StageFormulaReadouts } from './components/KatexFormulaCard.js';
import { WidgetControls, useWidgetTransform } from './components/WidgetControls.js';
import { buildPresenterWindowUrl, PresenterSyncBridge, commandMatchesStage, type StageSnapshotPayload } from './presentation/presenterSync.js';

const LazyExcalidrawOverlay = React.lazy(() =>
  import('./components/ExcalidrawOverlay.js').then((m) => ({ default: m.ExcalidrawOverlay }))
);

// Teaching packs contain eager JSON imports, but are only needed when the
// teacher opens the drawer. Preserve the full offline pack in the PWA cache.
const LazyTeachingPackDrawer = React.lazy(() =>
  import('./components/TeachingPackDrawer.js').then((m) => ({ default: m.TeachingPackDrawer }))
);

const LazyAnalysisLabDrawer = React.lazy(() =>
  import('./components/AnalysisLabDrawer.js').then((m) => ({ default: m.AnalysisLabDrawer }))
);

const LazyCommandPalette = React.lazy(() =>
  import('./components/CommandPalette.js').then((m) => ({ default: m.CommandPalette }))
);

const LazyExportStudioDrawer = React.lazy(() =>
  import('./components/ExportStudioDrawer.js').then((m) => ({ default: m.ExportStudioDrawer }))
);

const LazyAiCopilotDrawer = React.lazy(() =>
  import('./components/AiCopilotDrawer.js').then((m) => ({ default: m.AiCopilotDrawer }))
);

const LazyModelGuideDrawer = React.lazy(() =>
  import('./components/ModelGuideDrawer.js').then((m) => ({ default: m.ModelGuideDrawer }))
);

const LazyLiveFormulaCard = React.lazy(() => import('./presentation/LiveFormulaCard.js'));

const LazyPresenterView = React.lazy(() => import('./presentation/PresenterView.js'));

const LazyStoryStageHud = React.lazy(() => import('./presentation/StoryStageHud.js').then((m) => ({ default: m.StoryStageHud })));

const LazyExternalSimStage = React.lazy(() =>
  import('./components/ExternalSimStage.js').then((m) => ({ default: m.ExternalSimStage }))
);

const LazyDeclarativeHost = React.lazy(() =>
  import('./v5-scene/DeclarativeHost.js').then((m) => ({ default: m.DeclarativeHost }))
);

const SPEED_OPTIONS = [0.1, 0.25, 0.5, 1, 2] as const;
const WORKBENCH_TITLES: Readonly<Record<string, string>> = {
  'em-induction-double-rod': '电磁感应·单杆切割',
  'builder-optics-ray': '几何光学·全反射与折射',
  'optics-ray-studio': '几何光学·全反射与折射',
  'builder-circuit-mna': '自由拓扑电路·非线性 MNA',
  'circuit-dc-capacitor-mna': '自由拓扑电路·非线性 MNA',
  'em-3d-magnetic-fields': '3D空间电磁场·螺旋轨迹'
};

const OPTICS_TITLES: Readonly<Record<string,string>>={
  'tir-interface':'几何光学·全反射与折射',
  'parallel-slab':'几何光学·平行玻璃砖',
  'prism-dispersion':'几何光学·三棱镜色散',
  'optical-fiber':'几何光学·光导纤维',
  'double-slit':'波动光学·双缝干涉',
  'thin-lens-imaging':'几何光学·薄凸透镜成像'
};
/** Telemetry can change on every physical paint. Subscribe only at the
 * instruments, never the stage, catalogue, drawers or transport controls. */
function Instrument({ children }: { children: (sample: TelemetrySummary) => React.ReactNode }) {
  const sample = useClassroomStore(state => state.telemetry);
  return children(sample);
}

const ClassroomApp: React.FC = () => {
  const store = useClassroomStore(useShallow(({ telemetry: _sample, ...controls }) => controls));
  const openingPresenterRef = useRef(false);
  const openingPresenterTimerRef = useRef<number | null>(null);
  const surface = usePresentationSurface(store.fullscreenPresentation, () => {
    // Opening the presenter popup steals focus and causes Chromium to exit OS fullscreen;
    // keep the stage/story presentation alive in window mode instead of kicking back to studio.
    if (openingPresenterRef.current) return;
    store.setAppMode('studio');
  });
  useEffect(() => () => {
    if (openingPresenterTimerRef.current !== null) window.clearTimeout(openingPresenterTimerRef.current);
  }, []);
  const studioRoot = useRef<HTMLDivElement>(null);
  const restoreFocus = useRef<HTMLElement | null>(null);
  useLayoutEffect(()=>{
    // Chrome can retain focus on the hidden launcher during the async native
    // transition. A quick Space then clicks it a second time and exits.
    if (store.fullscreenPresentation) {
      const previous=document.activeElement;
      restoreFocus.current=previous instanceof HTMLElement && previous!==document.body ? previous : null;
      studioRoot.current?.focus({preventScroll:true});
    } else {
      const previous=restoreFocus.current;
      restoreFocus.current=null;
      if(previous?.isConnected && previous.getClientRects().length)previous.focus({preventScroll:true});
    }
  },[store.fullscreenPresentation]);
  const simCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const snapshotsGetterRef = useRef<() => readonly RecordedTelemetryFrame[]>(() => []);
  const [teachingPackOpen, setTeachingPackOpen] = useState(false);
  const [analysisLabOpen, setAnalysisLabOpen] = useState(false);
  const [labExperimentId,setLabExperimentId]=useState<string|null>(null);
  const [labIntentBaseline,setLabIntentBaseline]=useState<{modelId:string;modelVersion:string;params:ParamRecord;source:IntentEvidenceDocumentV1}|null>(null);
  const [exportStudioOpen, setExportStudioOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [aiCopilotOpen, setAiCopilotOpen] = useState(false);
  const [modelGuideOpen, setModelGuideOpen] = useState(false);
  const [catalogSourceFilter, setCatalogSourceFilter] = useState<CatalogSourceFilter>('all');
  const [actionCommand, setActionCommand] = useState<{ modelId: string; epoch: number; id: string; nonce: number } | null>(null);
  const [aiEvidenceText,setAiEvidenceText]=useState<string|null>(null);
  const [aiEvidenceRevision,setAiEvidenceRevision]=useState(0);
  const [toolsOpen, setToolsOpen] = useState(false);
  const toolsMenu = useRef<HTMLDivElement>(null);
  const transportRef = useRef<HTMLDivElement>(null);
  const formulaRef = useRef<HTMLDivElement>(null);
  const stageControlsRef = useRef<HTMLDivElement>(null);
  const transportWidget = useWidgetTransform('topbar-transport', 'top center');
  const formulaWidget = useWidgetTransform('fullscreen-formula', 'top right');
  const stageControlsWidget = useWidgetTransform('fullscreen-controls', 'bottom center');
  const lastRoute = useRef([store.selectedPluginId, store.activePresetId, store.activeExperimentId] as const);
  const lastExtRoute = useRef<string | null>(store.activeExternalSimId);
  useEffect(() => {
    if (store.activeExternalSimId) {
      if (lastExtRoute.current === store.activeExternalSimId) return;
      const next = new URL(window.location.href);
      next.searchParams.set('ext', store.activeExternalSimId);
      next.searchParams.delete('model');
      next.searchParams.delete('preset');
      next.searchParams.delete('experiment');
      window.history.replaceState(window.history.state, '', next);
      lastExtRoute.current = store.activeExternalSimId;
      return;
    }
    const returningFromExternal = lastExtRoute.current !== null;
    lastExtRoute.current = null;
    // Follow committed built-in lessons only, never serialize parameter overrides,
    // imported scene contents, presentation beats, or private lesson identifiers.
    if(store.appMode!=='studio'||store.isLessonTransitioning||store.lessonPresentation||!store.activePresetId)return;
    const activeExp = store.activeExperimentId ? getExperimentById(store.activeExperimentId) : undefined;
    const expStillMatches =
      activeExp &&
      activeExp.modelId === store.selectedPluginId &&
      (store.activePresetId === activeExp.presetId || (activeExp.comparePresetIds?.includes(store.activePresetId) ?? false));
    if (activeExp && !expStillMatches) {
      store.setActiveExperimentId(null);
    }
    const effectiveExpId = expStillMatches ? activeExp.id : null;
    const [model,preset,expId]=lastRoute.current;
    if(!returningFromExternal&&model===store.selectedPluginId&&preset===store.activePresetId&&expId===effectiveExpId)return;
    const next=new URL(window.location.href);
    next.searchParams.delete('ext');
    if (effectiveExpId) {
      next.searchParams.set('experiment', effectiveExpId);
      next.searchParams.delete('model');
      next.searchParams.delete('preset');
    } else {
      next.searchParams.delete('experiment');
      next.searchParams.set('model',store.selectedPluginId);
      next.searchParams.set('preset',store.activePresetId);
    }
    window.history.replaceState(window.history.state,'',next);
    lastRoute.current=[store.selectedPluginId,store.activePresetId,effectiveExpId];
  },[store.activeExternalSimId,store.activeExperimentId,store.selectedPluginId,store.activePresetId,store.appMode,store.lessonPresentation,store.isLessonTransitioning,store.setActiveExperimentId]);
  // A compact workbench opens on the experiment, not on a covering inspector.
  // This is an initial layout choice only; subsequent rotation and model changes
  // must not override the teacher's explicit panel preference.
  useEffect(()=>{
    const current=useClassroomStore.getState();
    if(window.matchMedia('(max-width: 600px), (max-height: 440px)').matches) current.setRightSidebarOpen(false);
    if(window.matchMedia('(max-height: 440px)').matches&&current.selectedPluginId==='em-induction-double-rod')current.setOscilloscopeCollapsed(true);
  },[]);
  const [portraitViewport,setPortraitViewport]=useState(()=>window.matchMedia('(orientation: portrait)').matches);
  const wideLandscapeQuery = '(min-width: 1600px) and (orientation: landscape)';
  const referenceLandscapeQuery = '(min-width: 1000px) and (min-height: 500px) and (orientation: landscape)';
  const [referenceLandscape,setReferenceLandscape]=useState(()=>window.matchMedia(referenceLandscapeQuery).matches);
  const [wideLandscapeViewport,setWideLandscapeViewport]=useState(()=>window.matchMedia(wideLandscapeQuery).matches);
  useEffect(()=>{
    const query=window.matchMedia('(orientation: portrait)');
    const wide=window.matchMedia(wideLandscapeQuery);
    const reference=window.matchMedia(referenceLandscapeQuery);
    const sync=()=>{setPortraitViewport(query.matches);setWideLandscapeViewport(wide.matches);setReferenceLandscape(reference.matches);};
    sync();query.addEventListener('change',sync);wide.addEventListener('change',sync);reference.addEventListener('change',sync);
    return ()=>{query.removeEventListener('change',sync);wide.removeEventListener('change',sync);reference.removeEventListener('change',sync);};
  },[wideLandscapeQuery,referenceLandscapeQuery]);
  const [labFrames, setLabFrames] = useState<readonly RecordedTelemetryFrame[]>([]);
  const [presenterSession, setPresenterSession] = useState(() => new URLSearchParams(window.location.search).get('session'));
  const [presenterError, setPresenterError] = useState<string | null>(null);
  const [laserPointer, setLaserPointer] = useState<{ x: number; y: number } | null>(null);
  const laserLastAtRef = useRef(-Infinity);

  const openIntentAnalysis=async(scene:SceneDSL,modelVersion:string,source:IntentEvidenceDocumentV1)=>{
    const before=useClassroomStore.getState().resetNonce;
    await useClassroomStore.getState().applyExternalState(scene.modelId,scene.presetId,scene.params);
    const now=useClassroomStore.getState();
    if(now.resetNonce===before||now.loadedPlugin.meta.id!==scene.modelId||now.loadedPlugin.meta.version!==modelVersion||
      Object.keys(now.params).length!==Object.keys(scene.params).length||Object.entries(scene.params).some(([key,value])=>now.params[key]!==value))
      throw Error('实际载入的模型、版本或参数与验证初态不一致；未打开扫描。');
    setLabFrames([]);setLabExperimentId(null);setLabIntentBaseline({modelId:scene.modelId,modelVersion,params:{...scene.params},source});
    setAiCopilotOpen(false);setAiEvidenceText(null);setAnalysisLabOpen(true);
  };
  const handleRegisterSnapshotsGetter = useCallback(
    (getter: () => readonly RecordedTelemetryFrame[]) => {
      snapshotsGetterRef.current = getter;
    },
    []
  );

  const plugin = store.loadedPlugin;
  // E04 short workbenches and T02 tablet workbenches expose either inspector
  // or scope when their floating instruments cannot coexist without occlusion.
  const tabletThermalMd=plugin.meta.id==='thermo-cycles-kinetic-md'&&store.params.mode==='kinetic-md-box';
  const workbenchInstrumentConflict=()=>!store.fullscreenPresentation&&(
    (plugin.meta.id==='em-induction-double-rod'&&window.matchMedia('(max-height: 440px)').matches)||
    (tabletThermalMd&&window.matchMedia('(min-width: 768px) and (max-width: 1023px)').matches));
  const toolsHomeRef=useRef<HTMLButtonElement>(null);
  const toggleWorkbenchInspector=()=>{
    const open=!store.rightSidebarOpen;
    if(open&&workbenchInstrumentConflict())store.setOscilloscopeCollapsed(true);
    store.setRightSidebarOpen(open);
  };
  const toggleWorkbenchScope=()=>{
    const open=store.oscilloscopeCollapsed;
    if(open&&workbenchInstrumentConflict())store.setRightSidebarOpen(false);
    store.setOscilloscopeCollapsed(!open);
  };
  useEffect(()=>{
    const queries=[window.matchMedia('(max-height: 440px)'),window.matchMedia('(min-width: 768px) and (max-width: 1023px)')];
    const sync=()=>{if(workbenchInstrumentConflict()&&store.rightSidebarOpen&&!store.oscilloscopeCollapsed)store.setOscilloscopeCollapsed(true);};
    sync();queries.forEach(q=>q.addEventListener('change',sync));return()=>queries.forEach(q=>q.removeEventListener('change',sync));
  },[plugin.meta.id,tabletThermalMd,store.fullscreenPresentation,store.rightSidebarOpen,store.oscilloscopeCollapsed,store.setOscilloscopeCollapsed]);
  const thermalCycle=plugin.meta.id==='thermo-cycles-kinetic-md';
  const quantumStatic=plugin.meta.id==='modern-photoelectric-compton';
  const atomic=plugin.meta.id==='modern-rutherford-bohr',atomicStatic=atomic&&store.params.mode==='bohr';
  const relativityModel=plugin.meta.id==='comp-relativity-quantum-tunneling',relativityStatic=relativityModel&&store.params.mode==='minkowski-relativity';
  const nuclearStatic=plugin.meta.id==='modern-nuclear-recoil-decay'&&store.params.mode!=='half-life-mc';
  const mechanicsTapeStatic=plugin.meta.id==='exp-mechanics-error-lab'&&store.params.scenario==='synthetic-tape';
  const projectileHalted = useClassroomStore(state =>
    state.loadedPlugin.meta.id === 'mech-projectile-coupling' && Boolean(state.telemetry.observables.terminal));
  const projectileLocked=()=>plugin.meta.id==='mech-projectile-coupling'&&Boolean(useClassroomStore.getState().telemetry.observables.terminal);
  const clockLocked=clockLockedFor(plugin,store.params);
  const thermoStatic=mechanicsTapeStatic||(plugin.meta.id==='thermo-piston-gas-laws'&&store.params.mode!=='stop-pin-cylinder')||(thermalCycle&&store.params.mode!=='kinetic-md-box')||quantumStatic||atomicStatic||nuclearStatic||relativityStatic;
  const v2Plugin = plugin as SimulationPluginV2<ParamRecord, unknown>;
  const liveFormulas = selectLiveFormulas(isSimulationPluginV3(plugin) ? plugin.liveFormulas : undefined, store.params);
  const storyNavigationRef = useRef<StoryNavigation | null>(null);
  const storyCameraCaptureRef = useRef<StoryCameraCapture | null>(null);
  const morphProgressRef = useRef(store.view3dEnabled ? 0 : 1);
  const decks = useMemo(() => getStoryDecks(plugin, store.lessonPresentation?.deck), [plugin, store.lessonPresentation?.deck]);
  const storyDeck = store.appMode === 'story' ? decks.find((deck) => deck.id === store.activeDeckId) : undefined;
  const s02StockStory = isStockS02Story(plugin,storyDeck);
  const resetPresentation = () => {
    const state = useClassroomStore.getState();
    if (state.isLessonTransitioning) return;
    if (state.appMode === 'story' && state.storyBeatIndex >= 0 &&
        storyNavigationRef.current?.goTo(state.storyBeatIndex)) return;
    state.triggerReset();
  };
  // Read the current store at invocation; presenter effects and keyboard listeners
  // must not keep a stale lesson or segment in a closure.
  const navigatePresentation = (direction: 'next' | 'prev') => {
    const state = useClassroomStore.getState();
    if (state.appMode !== 'story' || state.isLessonTransitioning || state.storyBeatIndex < 0) return;
    const run = state.lessonPresentation;
    if (run && !run.preview) {
      if (direction === 'next' && state.storyBeatIndex === run.deck.beats.length - 1 && run.index < run.document.segments.length - 1) {
        void state.navigateLesson(1); return;
      }
      if (direction === 'prev' && state.storyBeatIndex === 0 && run.index > 0) {
        void state.navigateLesson(-1); return;
      }
    }
    if (direction === 'next') storyNavigationRef.current?.next();
    else storyNavigationRef.current?.prev();
  };
  const hasPresentationFormula = useClassroomStore(state =>
    state.fullscreenPresentation && state.telemetry.formulaItems.length > 0) || liveFormulas.length > 0;
  // Keep the formula card outside graph-rich 2D stages; an overlay hides actual plotted data.
  const portraitMechanicsLayout = portraitViewport && ['mech-kinematics-chase', 'mech-spring-separation', 'astro-orbital-mechanics', 'mech-dynamic-equilibrium', 'mech-constrained-velocity', 'mech-collision-recoil'].includes(plugin.meta.id);
  // Direct portrait flagship stage: reserve a real formula lane instead of
  // shrinking the induction apparatus beside an upper-right overlay, or
  // allowing the circuit's terminal voltage label to approach that overlay.
  // The reference landscape and existing Story paths are deliberately unchanged.
  const portraitFlagshipDirectLayout = portraitViewport && store.appMode === 'stage' &&
    ['em-induction-double-rod', 'builder-circuit-mna'].includes(plugin.meta.id);
  const portraitGeneratorLayout = portraitViewport && plugin.meta.id === 'em-ac-generator-rms';
  const portraitTransformerLayout = portraitViewport && plugin.meta.id === 'em-transformer-grid';
  // The narrow induction/vortex presentation needs a full-width stage, not a right-side formula overlay.
  const portraitInductionLayout = portraitViewport && ['em-wireframe-rotation','em-eddy-vortex-field'].includes(plugin.meta.id);
  const portraitRollingLayout=portraitViewport&&['comp-rigid-rolling-slip','builder-custom-ode-lab'].includes(plugin.meta.id);
  const portraitFusionLayout=portraitViewport&&plugin.meta.id==='stse-tokamak-magnetic-mirror';
  const portraitChaosLayout=portraitViewport&&['comp-chaos-normal-coriolis','comp-relativity-quantum-tunneling'].includes(plugin.meta.id);
  const portraitRutherfordLayout=portraitViewport&&plugin.meta.id==='modern-rutherford-bohr'&&store.params.mode==='rutherford';
  const portraitQuantumLayout=portraitViewport&&plugin.meta.id==='modern-photoelectric-compton';
  const portraitHalfLifeLayout=portraitViewport&&plugin.meta.id==='modern-nuclear-recoil-decay'&&store.params.mode==='half-life-mc';
  const portraitCapacitorLayout=portraitViewport&&plugin.meta.id==='em-capacitor-millikan';
  const densePresentationLayout = portraitFlagshipDirectLayout || portraitRollingLayout || portraitChaosLayout || portraitFusionLayout || portraitCapacitorLayout || portraitHalfLifeLayout || portraitInductionLayout || portraitGeneratorLayout || portraitTransformerLayout || portraitMechanicsLayout || ['optics-wave-interference', 'thermo-piston-gas-laws', 'thermo-cycles-kinetic-md', 'modern-photoelectric-compton', 'exp-electrical-error-lab', 'exp-mechanics-error-lab', 'em-electrostatic-field', 'stse-gravity-assist-rendezvous', 'stse-em-launch-regen-brake', 'builder-mechanics-lab'].includes(plugin.meta.id) || (plugin.meta.id === 'modern-rutherford-bohr' && store.params.mode === 'rutherford');
  // A portrait title must keep every authored word, including generated and
  // authored Story decks. The existing formula lane and camera own their
  // geometry; wrapping changes neither physical state nor desktop typography.
  const wrapPortraitTitle = portraitViewport;
  const s02DirectSpatial = plugin.meta.id==='stse-em-devices-suite' && store.appMode==='stage' && store.view3dEnabled;
  const c01DirectSpatial = plugin.meta.id==='builder-composite-em-field' && store.appMode==='stage' && store.view3dEnabled;
  const reservePresentationTitle = (portraitViewport && plugin.meta.id === 'exp-electrical-error-lab') || c01DirectSpatial || s02DirectSpatial || portraitFlagshipDirectLayout || portraitRollingLayout || portraitChaosLayout || portraitFusionLayout || portraitCapacitorLayout || portraitHalfLifeLayout || portraitInductionLayout || s02StockStory || portraitGeneratorLayout || portraitMechanicsLayout || ['em-transformer-grid','thermo-piston-gas-laws', 'em-electrostatic-field', 'em-ac-field-oscilloscope', 'builder-circuit-mna', 'stse-gravity-assist-rendezvous', 'exp-mechanics-error-lab', 'modern-photoelectric-compton', 'thermo-cycles-kinetic-md', 'stse-em-launch-regen-brake', 'builder-mechanics-lab'].includes(plugin.meta.id) || (plugin.meta.id === 'modern-rutherford-bohr' && store.params.mode === 'rutherford');
  // E04 authored spatial cameras own their pose; reserve actual canvas space rather than refitting behind an overlay.
  // On big landscape M07 Story, the overlay hides the sweep's right plotted endpoint.
  const dockTurntableStorySweep = wideLandscapeViewport && store.appMode === 'story' &&
    plugin.meta.id === 'mech-conical-turntable' && store.params.mode === 'turntable-dual' && store.activeLayers.includes('sweep');
  // W01's generated slope beat uses the whole real wave from -4 to +4 m.
  // Dock only this witnessed Story chart; keep direct presentation and
  // other beats' existing viewport choices.
  const dockWaveSlopeStory = store.appMode === 'story' &&
    storyDeck?.id === 'wave-vibration-coupling:presets' &&
    (storyDeck.beats[store.storyBeatIndex]?.id === 'transverse-slope-rule' ||
      (store.storyBeatIndex < 0 && store.activePresetId === 'transverse-slope-rule'));
  // The direct landscape solenoid uses a real corner overlay, not a full-height
  // formula dock that cuts the WebGL stage and its field/background at a seam.
  const e10CompactHero=referenceLandscape && store.appMode==='stage' && store.fullscreenPresentation && store.view3dEnabled && plugin.meta.id==='em-3d-magnetic-fields' && store.params.geometryType==='finite-solenoid';
  const dockPresentationFormula = store.fullscreenPresentation && hasPresentationFormula && !e10CompactHero && (c01DirectSpatial || s02DirectSpatial || s02StockStory || densePresentationLayout || dockTurntableStorySweep || dockWaveSlopeStory || (store.appMode === 'story' && plugin.meta.id === 'em-induction-double-rod') || plugin.meta.id === 'em-3d-magnetic-fields' || plugin.meta.id === 'builder-optics-ray' || (portraitViewport && plugin.meta.id==='exp-mechanics-error-lab'));
  // The Hohmann card has two stacked formulas plus a three-row readout.
  // Recover vertical padding only in its portrait dock; the math stays full size.
  const compactHohmannPortrait = dockPresentationFormula && portraitViewport &&
    plugin.meta.id === 'astro-orbital-mechanics' && store.params.mode === 'hohmann-transfer';
  const portraitDockedControls=portraitViewport&&dockPresentationFormula;
  const dockPresentationControls=store.appMode === 'story' || c01DirectSpatial || s02DirectSpatial || portraitDockedControls || densePresentationLayout;
  // Exact direct landscape models with measured stage TeX overflow; keep
  // story, portrait, workbench and the other models' formula layout untouched.
  const stageTailMainReflow=referenceLandscape && store.appMode==='stage' && store.fullscreenPresentation && ['builder-custom-ode-lab','mech-collision-recoil'].includes(plugin.meta.id);
  const stageTailReadoutIds=referenceLandscape && store.appMode==='stage' && store.fullscreenPresentation
    ? plugin.meta.id==='em-3d-magnetic-fields' ? ['uniform-helix-state']
      : plugin.meta.id==='stse-tokamak-magnetic-mirror' ? ['magnetic-mirror-mu']
      : plugin.meta.id==='comp-three-body-gravity' ? ['three-body-newton','three-body-cons']
      : plugin.meta.id==='tb-b1-force-composition' ? ['parallelogram-law','force-range'] : []
    : [];
  const highlightedFormulaId = storyDeck?.beats[store.storyBeatIndex]?.layerOverrides?.highlightFormulaId;
  const has3dView =
    v2Plugin.renderMode === 'three3d' ||
    v2Plugin.renderMode === 'hybrid' ||
    Boolean(v2Plugin.mountThreeScene);


  const openPresenter = () => {
    if (typeof BroadcastChannel === 'undefined') { setPresenterError('当前浏览器不支持双屏通信'); return; }
    if (document.fullscreenElement === document.documentElement) {
      openingPresenterRef.current = true;
      if (openingPresenterTimerRef.current !== null) window.clearTimeout(openingPresenterTimerRef.current);
      const resetGuard = () => {
        window.setTimeout(() => { openingPresenterRef.current = false; }, 0);
        if (openingPresenterTimerRef.current !== null) {
          window.clearTimeout(openingPresenterTimerRef.current);
          openingPresenterTimerRef.current = null;
        }
      };
      document.addEventListener('fullscreenchange', resetGuard, { once: true });
      openingPresenterTimerRef.current = window.setTimeout(() => {
        document.removeEventListener('fullscreenchange', resetGuard);
        openingPresenterRef.current = false;
        openingPresenterTimerRef.current = null;
      }, 1500);
    }
    const session = presenterSession ?? Array.from(crypto.getRandomValues(new Uint32Array(4)), (n) => n.toString(16).padStart(8, '0')).join('');
    const url = new URL(window.location.href);
    url.searchParams.set('session', session);
    window.history.replaceState(null, '', url);
    setPresenterSession(session);
    const popup = window.open(buildPresenterWindowUrl(session, plugin.meta.id), `physforge-presenter-${session}`, 'popup,width=1100,height=800');
    setPresenterError(popup ? null : '副屏窗口被浏览器拦截，请允许弹窗或使用手动打开链接');
  };

  useEffect(() => {
    if (!presenterSession) return;
    let bridge: PresenterSyncBridge;
    const snapshot = (): StageSnapshotPayload => {
      const state = useClassroomStore.getState();
      const p = state.loadedPlugin;
      const v2 = p as SimulationPluginV2<ParamRecord, unknown>;
      const deck = state.appMode === 'story' ? getStoryDecks(p, state.lessonPresentation?.deck).find((d) => d.id === state.activeDeckId) : undefined;
      const beat = deck?.beats[state.storyBeatIndex];
      const run = state.lessonPresentation;
      const observables = Object.fromEntries(Object.entries(state.telemetry.observables).filter(([, value]) => Number.isFinite(value)));
      return { modelId: p.meta.id, modelTitle: p.meta.title, appMode: state.appMode,
        isPlaying: state.isPlaying, isBlackout: state.isBlackout, morphT: morphProgressRef.current,
        simTime: state.telemetry.t, deckId: deck?.id ?? null, beatIndex: deck ? state.storyBeatIndex : -1,
        paramContextEpoch: state.paramContextEpoch, totalBeats: deck?.beats.length ?? 0, currentCaption: beat?.caption ?? '', speakerNotes: beat?.speakerNotes ?? '',
        nextBeatTitle: deck?.beats[state.storyBeatIndex + 1]?.title ?? (run && !run.preview ? run.document.segments[run.index + 1]?.label : undefined) ?? null, observables, params: state.params,
        ...(run ? { lessonProgress: { index: run.index, count: run.document.segments.length, preview: run.preview, transitioning: state.isLessonTransitioning } } : {}),
        paramSchema: p.paramSchema, canMorph: v2.renderMode === 'three3d' || v2.renderMode === 'hybrid' || Boolean(v2.mountThreeScene),
        freezeBadge: state.autoFreezeBadge };
    };
    try {
      bridge = new PresenterSyncBridge(presenterSession, 'stage', (envelope) => {
        if (envelope.sender !== 'presenter') return;
        const cmd = envelope.msg;
        if (cmd.type === 'CMD_REQUEST_SYNC') { bridge.broadcastSnapshot(snapshot(), true); return; }
        const state = useClassroomStore.getState();
        if (state.appMode === 'studio' || state.isLessonTransitioning) return;
        if (!commandMatchesStage(cmd, { modelId: state.loadedPlugin.meta.id,
          deckId: state.appMode === 'story' ? state.activeDeckId : null, paramContextEpoch: state.paramContextEpoch })) {
          bridge.broadcastSnapshot(snapshot(), true);
          return;
        }
        switch (cmd.type) {
          case 'CMD_NEXT_BEAT': navigatePresentation('next'); break;
          case 'CMD_PREV_BEAT': navigatePresentation('prev'); break;
          case 'CMD_GOTO_BEAT': if (state.appMode === 'story') storyNavigationRef.current?.goTo(cmd.index); break;
          case 'CMD_TOGGLE_PLAY': if (!projectileLocked()) state.togglePlaying(); break;
          case 'CMD_RESET_SIM': resetPresentation(); break;
          case 'CMD_TOGGLE_MORPH_2D': if (snapshot().canMorph) state.toggleView3d(); break;
          case 'CMD_TOGGLE_BLACKOUT': state.toggleBlackout(); break;
          case 'CMD_SET_PARAM': {
            const field = state.loadedPlugin.paramSchema.find((item) => item.key === cmd.paramKey);
            if (!field || state.params[cmd.paramKey] === cmd.value) break;
            if (field.kind === 'number' && typeof cmd.value === 'number' && cmd.value >= field.min && cmd.value <= field.max ||
                field.kind === 'boolean' && typeof cmd.value === 'boolean' ||
                field.kind === 'select' && typeof cmd.value === 'string' && field.options.some((option) => option.value === cmd.value)) {
              state.updateParam(cmd.paramKey, cmd.value);
            }
            break;
          }
          case 'CMD_LASER_POINTER':
            laserLastAtRef.current = performance.now();
            setLaserPointer(cmd.active && !state.isBlackout ? { x: cmd.normX, y: cmd.normY } : null);
            break;
        }
      });
    } catch {
      setPresenterError('双屏通信通道创建失败');
      return;
    }
    const timer = window.setInterval(() => {
      bridge.broadcastSnapshot(snapshot());
      if (performance.now() - laserLastAtRef.current > 2000) setLaserPointer((current) => current ? null : current);
    }, 1000 / 15);
    bridge.broadcastSnapshot(snapshot(), true);
    return () => { window.clearInterval(timer); bridge.close(); setLaserPointer(null); };
  }, [presenterSession]);

  // Blackout, lesson transitions and exit invalidate a laser gesture from the previous stage.
  useEffect(() => {
    if (store.isBlackout || store.isLessonTransitioning || store.appMode === 'studio') setLaserPointer(null);
  }, [store.isBlackout, store.isLessonTransitioning, store.appMode, plugin.meta.id]);

  useEffect(()=>{
    if(!toolsOpen)return;
    if(store.appMode!=='studio'||commandPaletteOpen||teachingPackOpen||exportStudioOpen||analysisLabOpen||aiCopilotOpen){
      setToolsOpen(false);return;
    }
    const outside=(ev:PointerEvent)=>{
      if(ev.target instanceof Node&&!toolsMenu.current?.contains(ev.target)&&!toolsHomeRef.current?.contains(ev.target))setToolsOpen(false);
    };
    const dismiss=(ev:KeyboardEvent)=>{
      if(ev.key!=='Escape'||ev.isComposing||ev.defaultPrevented)return;
      ev.preventDefault();setToolsOpen(false);toolsHomeRef.current?.focus({preventScroll:true});
    };
    document.addEventListener('pointerdown',outside,true);
    document.addEventListener('keydown',dismiss);
    return ()=>{document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',dismiss);};
  },[toolsOpen,store.appMode,commandPaletteOpen,teachingPackOpen,exportStudioOpen,analysisLabOpen,aiCopilotOpen]);

  // 同步文档主题属性
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', store.theme);
  }, [store.theme]);

  // 课堂快捷键支持（Ctrl+K 全局检索、Ctrl+Z/Shift+Z 撤销重做、1-9 预设、Space 播放、S 单步、R 重置、P 遮罩、B 大屏、F 演说）
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (e.defaultPrevented || e.isComposing || target?.closest('input, select, textarea, [contenteditable="true"]')) return;
      // A native disclosure needs Space for its own activation, including in presentation.
      if (e.key === ' ' && target?.closest('button, summary, [role="button"]')) return;
      if (store.annotationOpen || commandPaletteOpen || teachingPackOpen || analysisLabOpen || exportStudioOpen || aiCopilotOpen || modelGuideOpen) return;
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.shiftKey && e.key === 'F5') {
        e.preventDefault();
        if (!e.repeat) { surface.request(); store.setAppMode('story', decks[0]?.id); }
        return;
      }
      if (!e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'F11') {
        e.preventDefault();
        if (!e.repeat) { surface.request(); store.setAppMode(store.appMode === 'studio' ? 'stage' : 'studio'); }
        return;
      }
      if (store.appMode !== 'studio' && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const command = resolvePresentationHotkey(store.appMode, e.key);
        if (command) {
          // Held keys must not toggle or skip repeatedly.
          e.preventDefault();
          if (e.repeat) return;
          if (useClassroomStore.getState().isLessonTransitioning && command !== 'exit') return;
          if (command === 'next') navigatePresentation('next');
          else if (command === 'prev') navigatePresentation('prev');
          else if (command === 'play-toggle' && !projectileLocked()) store.togglePlaying();
          else if (command === 'blackout') store.toggleBlackout();
          else if (command === 'mirror' && has3dView) store.toggleView3d();
          else if (command === 'exit') store.setAppMode('studio');
        }
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandPaletteOpen((v) => !v);
        return;
      }
      if (store.activeExternalSimId) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) store.redoParam();
        else store.undoParam();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        store.redoParam();
        return;
      }

      if (store.appMode !== 'studio'||e.ctrlKey||e.metaKey||e.altKey||e.repeat) return;

      if ((e.key === 'f' || e.key === 'F') && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (!e.repeat) { surface.request(); store.toggleFullscreenPresentation(); }
        return;
      }

      if (e.key === ' ') {
        e.preventDefault();
        if (!projectileLocked()) store.togglePlaying();
      } else if (e.key === 'r' || e.key === 'R') {
        store.triggerReset();
      } else if (e.key === 's' || e.key === 'S') {
        if (!projectileLocked()) store.triggerStepOnce();
      } else if (e.key === 'p' || e.key === 'P') {
        store.togglePoeMask();
      } else if (e.key === 'b' || e.key === 'B') {
        store.toggleBigScreenMode();
      } else if (/^[1-9]$/.test(e.key)) {
        const idx = Number(e.key) - 1;
        const targetPreset = plugin.presets[idx];
        if (targetPreset) {
          store.applyPreset(targetPreset.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [plugin, store.activeExternalSimId, store.appMode, store.annotationOpen, commandPaletteOpen, teachingPackOpen, analysisLabOpen, exportStudioOpen, aiCopilotOpen, modelGuideOpen, has3dView, decks]);

  const toggleMeasureTool = (tool: Exclude<MeasureToolKind, 'none'>) => {
    store.setMeasureTool(store.measureTool === tool ? 'none' : tool);
  };

  const handleParamUpdate = (key: string, value: number | boolean | string) => {
    if (plugin.meta.id === 'builder-optics-ray' && key === 'incidentAngleDeg') {
      store.updateParamsBatch({ incidentAngleDeg: value as number, animateSweep: false }, '手动调整入射角');
      return;
    }
    store.updateParam(key, value);
  };

  return (
    <div
      ref={studioRoot} tabIndex={-1}
      data-testid="app-shell" data-presentation-surface={surface.mode}
      data-model-id={plugin.meta.id}
      data-active-preset={store.activePresetId ?? ''}
      data-app-mode={store.appMode}
      data-e10-compact-hero={e10CompactHero ? 'true' : undefined}
      data-stage-tail-reflow={stageTailMainReflow||stageTailReadoutIds.length>0 ? 'true' : undefined}
      data-e10-solenoid-presentation={store.appMode === 'stage' && store.fullscreenPresentation && store.view3dEnabled && plugin.meta.id === 'em-3d-magnetic-fields' && store.params.geometryType === 'finite-solenoid' ? 'true' : undefined}
      data-e10-floating-controls={store.fullscreenPresentation && store.view3dEnabled && plugin.meta.id === 'em-3d-magnetic-fields' && !dockPresentationControls ? 'true' : undefined}
      data-lesson-segment={store.lessonPresentation ? store.lessonPresentation.index : undefined}
      data-lesson-transitioning={store.isLessonTransitioning ? 'true' : undefined}
      className={`h-screen w-screen flex flex-col overflow-hidden select-none ${
        store.bigScreenMode ? 'big-screen-mode' : ''
      }`}
      style={{
        backgroundColor: 'var(--pf-bg)',
        color: 'var(--pf-text)'
      }}
    >
      {/* 顶部课堂控制工具栏（外部模型由 ExternalSimStage 自带 48px 专属顶栏接管） */}
      {!store.activeExternalSimId && (
      <header
        data-testid="topbar"
        className={`relative z-40 flex h-12 shrink-0 items-center justify-between border-b pl-[68px] pr-4 ${store.fullscreenPresentation ? 'hidden' : ''}`}
        style={{
          borderColor: 'var(--pf-border)',
          backgroundColor: 'var(--pf-topbar-bg)'
        }}
      >
        <div className="min-w-0 max-w-[34%]">
          <div className="truncate text-[14px] font-medium tracking-tight text-slate-100">
            {plugin.meta.id==='em-induction-double-rod'&&store.params.rodMode==='double'?'电磁感应·双杆切割':(plugin.meta.id==='em-3d-magnetic-fields'&&store.params.geometryType==='finite-solenoid'?'3D 电磁场 · 有限螺线管':plugin.meta.id==='builder-optics-ray'?OPTICS_TITLES[String(store.params.sceneMode)]:undefined) ?? WORKBENCH_TITLES[plugin.meta.id] ?? plugin.meta.title.replace(/\s*\([A-Z]\d+\)$/, '')}
          </div>
          <div className="flex items-center gap-2 font-mono text-[11px] tabular-nums text-slate-400">
            <span className="truncate">
              <Instrument>{sample => thermoStatic?(mechanicsTapeStatic?'独立合成纸带（非实测）· 调参比较':relativityStatic?'静态洛伦兹事件 · 调参比较':nuclearStatic?'静态理想化 · 调参比较':atomicStatic?'静态能级与谱线比较':quantumStatic?'静态量子实验 · 调参比较':thermalCycle?'静态解析循环 · 调参比较':'独立等温状态 · 调参比较'):atomic?`演示时间 ${sample.t.toFixed(2)} s`:plugin.meta.id==='astro-orbital-mechanics'?`演示时间 ${sample.t.toFixed(2)} s · τ = ${(sample.observables.tNorm??0).toFixed(2)} · 物理 ${Number.isFinite(sample.observables.tPhysicalS)?(Math.abs(sample.observables.tPhysicalS!)>=1e4?`${sample.observables.tPhysicalS!.toExponential(2)} s`:`${sample.observables.tPhysicalS!.toFixed(1)} s`):'—'}`:plugin.meta.id==='comp-three-body-gravity'?`t* = ${sample.t.toFixed(3)}（约化 · ${(sample.observables.tPhysicalDays??0).toFixed(2)} d）`:thermalCycle||relativityModel||plugin.meta.id==='stse-gravity-assist-rendezvous'||plugin.meta.id==='tb-b2-kepler-satellites'?`t* = ${sample.t.toFixed(2)}（约化）`:plugin.meta.id==='optics-wave-interference'?'静态归一化光强 · 调参比较':plugin.meta.id==='em-transformer-grid'?'稳态有效值 · 调参比较':clockLocked?'静态 · 调参比较':`t = ${sample.t.toFixed(2)} s`}</Instrument>
            </span>
            <button
              type="button"
              data-testid="btn-model-guide"
              aria-label="模型简介"
              title="查看本模型的物理建模说明、教学目的与操作建议"
              onClick={() => setModelGuideOpen(true)}
              className="shrink-0"
            >
              <Info className="h-3 w-3" aria-hidden="true" />
              <span>模型详解</span>
            </button>
          </div>
        </div>

        <div
          ref={transportRef}
          data-testid="topbar-transport"
          style={transportWidget.style}
          className="pf-floating-glass absolute left-1/2 flex h-9 -translate-x-1/2 items-center gap-1 rounded-full border border-white/10 p-1"
        >
          <button
            type="button"
            data-testid="btn-play-pause"
            disabled={clockLocked||projectileHalted} onClick={store.togglePlaying}
            aria-label={store.isPlaying ? '暂停' : '运行'}
            className={clockLocked||projectileHalted?"grid h-7 w-7 place-items-center rounded-full text-slate-400 opacity-40 cursor-not-allowed":"grid h-7 w-7 place-items-center rounded-full bg-sky-400 text-slate-950 shadow-[0_0_20px_rgba(56,189,248,0.7)] transition hover:bg-sky-300 cursor-pointer"}
          >
            {store.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          <button type="button" data-testid="btn-step" disabled={clockLocked||projectileHalted} onClick={store.triggerStepOnce} className="h-7 rounded-full px-2.5 text-[11px] text-slate-300 hover:bg-white/10 cursor-pointer" title={clockLocked?"静态课堂：请调参比较":"单步推进 (S)"}>单步</button>
          <button type="button" data-testid="btn-reset" onClick={store.triggerReset} className="h-7 rounded-full px-2.5 text-[11px] text-slate-300 hover:bg-white/10 cursor-pointer">重置</button>
          <select aria-label="播放倍速" disabled={clockLocked} value={store.playbackSpeed}
            style={{ flexGrow: 1.5, paddingInline: 0 }}
            onChange={(e) => store.setPlaybackSpeed(Number(e.target.value))} className="h-7 rounded-full bg-transparent px-1.5 font-mono text-[11px] text-slate-300 outline-none cursor-pointer">
            {SPEED_OPTIONS.map((speed) => <option key={speed} value={speed}>{speed.toFixed(speed === 0.25 ? 2 : 1)}x</option>)}
          </select>
          <WidgetControls
            id="topbar-transport"
            label="控制栏"
            corner="se"
            movePosition="top-center"
            targetRef={transportRef}
          />
        </div>

        <div data-testid="topbar-actions" className="relative flex shrink-0 items-center gap-2">
          <button type="button" ref={toolsHomeRef} data-testid="btn-tools-menu" aria-label="工具" aria-expanded={toolsOpen} onClick={() => setToolsOpen((open) => !open)} className="pf-top-pill">
            <Wrench className="h-4 w-4" /> <span>工具</span> <ChevronDown className="h-3 w-3 text-slate-500" />
          </button>
          <button type="button" data-testid="btn-export-studio" aria-label="导出" onClick={() => setExportStudioOpen(true)} className="pf-top-pill">
            <ImageIcon className="h-4 w-4" /> <span>导出</span>
          </button>
          <button type="button" data-testid="btn-fullscreen-speech" aria-label="全屏演说" onClick={()=>{surface.request();store.toggleFullscreenPresentation();}} className="pf-top-pill pf-top-pill-primary">
            <Maximize2 className="h-4 w-4" /> <span>全屏演说</span>
          </button>
        </div>

        {toolsOpen && (
          <div ref={toolsMenu} data-testid="tools-menu" className="pf-floating-glass absolute right-3 top-11 z-50 max-h-[calc(100vh-64px)] w-80 space-y-1 overflow-y-auto rounded-2xl border border-white/10 bg-slate-900/95 p-2 shadow-2xl backdrop-blur-2xl">
            <div className="px-2 pb-1 pt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-500">课堂工具</div>
            <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            data-testid="menu-btn-play-pause"
            disabled={clockLocked||projectileHalted} onClick={store.togglePlaying}
            className={clockLocked||projectileHalted?"pf-touch-target inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl border opacity-40 cursor-not-allowed":"pf-touch-target inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 text-slate-950 font-bold hover:bg-sky-400 transition cursor-pointer"}
          >
            {store.isPlaying ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
            <span>{store.isPlaying ? '暂停' : '运行'}</span>
          </button>

          <button
            type="button"
            data-testid="menu-btn-step"
            disabled={clockLocked||projectileHalted} onClick={store.triggerStepOnce}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <StepForward className="w-4 h-4" />
            <span>单步</span>
          </button>

          <button
            type="button"
            data-testid="menu-btn-reset"
            onClick={store.triggerReset}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>复位</span>
          </button>

          <select
            aria-label="工具菜单播放倍速" disabled={clockLocked}
            value={store.playbackSpeed}
            onChange={(e) => store.setPlaybackSpeed(Number(e.target.value))}
            className="pf-touch-target rounded-xl border px-2.5 py-1.5 text-sm cursor-pointer"
            style={{
              borderColor: 'var(--pf-border)',
              backgroundColor: 'var(--pf-surface-elevated)',
              color: 'var(--pf-text)'
            }}
          >
            {SPEED_OPTIONS.map((sp) => (
              <option key={sp} value={sp}>
                {sp}x
              </option>
            ))}
          </select>

          <button
            type="button"
            data-testid="btn-strobe"
            disabled={clockLocked} onClick={store.toggleStrobe}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.strobeEnabled ? 'var(--pf-accent)' : 'var(--pf-border)',
              backgroundColor: store.strobeEnabled ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
            }}
          >
            <Sparkles className="w-4 h-4" />
            <span>频闪</span>
          </button>

          <button
            type="button"
            data-testid="btn-poe-mask"
            onClick={store.togglePoeMask}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.poeMasked ? '#fbbf24' : 'var(--pf-border)',
              backgroundColor: store.poeMasked ? 'rgba(251, 191, 36, 0.16)' : 'transparent'
            }}
          >
            {store.poeMasked ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
            <span>POE 遮罩</span>
          </button>

          <button
            type="button"
            data-testid="btn-annotation"
            onClick={() => { setToolsOpen(false); store.toggleAnnotation(); }}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.annotationOpen ? '#fbbf24' : 'var(--pf-border)',
              backgroundColor: store.annotationOpen ? 'rgba(251, 191, 36, 0.2)' : 'transparent'
            }}
          >
            <PenTool className="w-4 h-4" />
            <span>板书批注</span>
          </button>

          <button
            type="button"
            data-testid="btn-theme"
            onClick={store.toggleTheme}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <SunMoon className="w-4 h-4" />
            <span>{store.theme === 'chalkboard' ? '黑板深蓝' : '投影白底'}</span>
          </button>

          <button
            type="button"
            data-testid="btn-big-screen"
            onClick={store.toggleBigScreenMode}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.bigScreenMode ? 'var(--pf-accent)' : 'var(--pf-border)',
              backgroundColor: store.bigScreenMode ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
            }}
          >
            {store.bigScreenMode ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
            <span>大屏模式</span>
          </button>

          <button
            type="button"
            data-testid="btn-undo"
            disabled={!store.canUndo}
            onClick={store.undoParam}
            title="撤销 (Ctrl+Z)"
            className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <Undo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="btn-redo"
            disabled={!store.canRedo}
            onClick={store.redoParam}
            title="重做 (Ctrl+Shift+Z)"
            className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer disabled:opacity-40"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <Redo2 className="w-4 h-4" />
          </button>

          <button
            type="button"
            data-testid="btn-menu-tool-ruler"
            onClick={() => toggleMeasureTool('ruler')}
            title="虚拟直尺"
            className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.measureTool === 'ruler' ? 'var(--pf-accent)' : 'var(--pf-border)',
              backgroundColor: store.measureTool === 'ruler' ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
            }}
          >
            <Ruler className="w-4 h-4" />
            <span>直尺</span>
          </button>

          <button
            type="button"
            data-testid="btn-menu-tool-protractor"
            onClick={() => toggleMeasureTool('protractor')}
            title="0.1° 量角器"
            className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.measureTool === 'protractor' ? '#fbbf24' : 'var(--pf-border)',
              backgroundColor: store.measureTool === 'protractor' ? 'rgba(251, 191, 36, 0.16)' : 'transparent'
            }}
          >
            <MoveDiagonal2 className="w-4 h-4" />
            <span>量角器</span>
          </button>

          <button
            type="button"
            data-testid="btn-menu-tool-compass"
            onClick={() => toggleMeasureTool('compass')}
            title="三点圆规"
            className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: store.measureTool === 'compass' ? '#34d399' : 'var(--pf-border)',
              backgroundColor: store.measureTool === 'compass' ? 'rgba(52, 211, 153, 0.16)' : 'transparent'
            }}
          >
            <Compass className="w-4 h-4" />
            <span>圆规</span>
          </button>

          {v2Plugin.getForceVectors && (
            <button
              type="button"
              data-testid="btn-auto-fbd"
              onClick={store.toggleAutoFbd}
              className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer"
              style={{
                borderColor: store.autoFbdEnabled ? '#fb7185' : 'var(--pf-border)',
                backgroundColor: store.autoFbdEnabled ? 'rgba(244, 63, 94, 0.16)' : 'transparent'
              }}
            >
              <span>受力FBD</span>
            </button>
          )}

          {v2Plugin.referenceFrames && v2Plugin.referenceFrames.length > 0 && (
            <select
              aria-label="观察参考系"
              data-testid="select-reference-frame"
              value={store.activeFrameId}
              onChange={(e) => store.setActiveFrameId(e.target.value)}
              className="pf-touch-target rounded-xl border px-2.5 py-1.5 text-sm cursor-pointer"
              style={{
                borderColor: 'var(--pf-border)',
                backgroundColor: 'var(--pf-surface-elevated)',
                color: 'var(--pf-text)'
              }}
            >
              <option value="ground">地面参考系</option>
              {v2Plugin.referenceFrames.map((rf) => (
                <option key={rf.id} value={rf.id}>
                  {rf.label}
                </option>
              ))}
            </select>
          )}

          {(v2Plugin.renderMode === 'three3d' || v2Plugin.renderMode === 'hybrid' || v2Plugin.mountThreeScene) && (
            <button
              type="button"
              data-testid="btn-view-3d"
              onClick={store.toggleView3d}
              className="pf-touch-target inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-sm cursor-pointer"
              style={{
                borderColor: store.view3dEnabled ? 'var(--pf-accent)' : 'var(--pf-border)',
                backgroundColor: store.view3dEnabled ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
              }}
            >
              <span>{store.view3dEnabled ? '切回 2D' : '3D 视角'}</span>
            </button>
          )}

          <button
            type="button"
            data-testid="btn-analysis-lab-menu"
            onClick={() => {
              setToolsOpen(false);
              setLabFrames(snapshotsGetterRef.current());
              setLabExperimentId(null);
              setAnalysisLabOpen(true);
            }}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: analysisLabOpen ? 'var(--pf-accent)' : 'var(--pf-border)',
              backgroundColor: analysisLabOpen ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
            }}
          >
            <Activity className="w-4 h-4" />
            <span>数据分析</span>
          </button>

          <button
            type="button"
            data-testid="btn-command-palette-menu"
            onClick={() => setCommandPaletteOpen(true)}
            title="全局检索与 Vault (Ctrl+K)"
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <Search className="w-4 h-4" />
            <span>检索 Ctrl+K</span>
          </button>

          <button
            type="button"
            data-testid="btn-export-studio-menu"
            onClick={() => setExportStudioOpen(true)}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: exportStudioOpen ? '#fbbf24' : 'var(--pf-border)',
              backgroundColor: exportStudioOpen ? 'rgba(251, 191, 36, 0.16)' : 'transparent'
            }}
          >
            <ImageIcon className="w-4 h-4" />
            <span>导出配图</span>
          </button>

          <button
            type="button"
            data-testid="btn-ai-copilot-menu"
            onClick={() => { setToolsOpen(false); setAiCopilotOpen(true); }}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: aiCopilotOpen ? '#38bdf8' : 'var(--pf-border)',
              backgroundColor: aiCopilotOpen ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
            }}
          >
            <Bot className="w-4 h-4" />
            <span>AI 建模</span>
          </button>

          <button
            type="button"
            data-testid="btn-teaching-pack-menu"
            onClick={() => setTeachingPackOpen((v) => !v)}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{
              borderColor: teachingPackOpen ? 'var(--pf-accent)' : 'var(--pf-border)',
              backgroundColor: teachingPackOpen ? 'rgba(56, 189, 248, 0.16)' : 'transparent'
            }}
          >
            <BookOpen className="w-4 h-4" />
            <span>教研导学案</span>
          </button>

          <button
            type="button"
            data-testid="btn-external-library-menu"
            onClick={() => {
              setCatalogSourceFilter('reference');
              store.setLeftSidebarOpen(true);
              setToolsOpen(false);
            }}
            className="pf-touch-target inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            <Compass className="w-4 h-4" />
            <span>外部参考库</span>
          </button>

          <button
            type="button"
            data-testid="btn-tools-parameter-panel"
            aria-expanded={store.rightSidebarOpen}
            aria-controls="workbench-parameter-panel"
            onClick={() => {toggleWorkbenchInspector();setToolsOpen(false);toolsHomeRef.current?.focus({preventScroll:true});}}
            className="pf-touch-target px-3 py-1.5 rounded-xl border text-sm cursor-pointer"
            style={{ borderColor: 'var(--pf-border)' }}
          >
            {store.rightSidebarOpen?'收起参数栏':'展开参数栏'}
          </button>
            </div>
          </div>
        )}
      </header>
      )}

      {store.selectionFailure&&!store.fullscreenPresentation&&(
        <div role="alert" className="pf-lesson-warning">
          {store.selectionFailure.kind==='unavailable'?'实验未载入，请检查网络。':store.selectionFailure.kind==='missing'?'找不到所选实验。':'此预设已不可用。'}当前课堂已保留。
          {store.selectionFailure.kind==='unavailable'&&<button type="button" data-testid="lesson-retry" onClick={store.selectionFailure.retry}>重试</button>}
          <button type="button" onClick={store.dismissSelectionFailure}>留在当前课堂</button>
        </div>
      )}
      {/* 主三栏工作区 */}
      <main className="relative flex min-h-0 flex-1 overflow-hidden">
        {!store.fullscreenPresentation && (
          <LeftCatalogSidebar
            selectedPluginId={store.selectedPluginId}
            activeExternalSimId={store.activeExternalSimId}
            isOpen={store.leftSidebarOpen}
            theme={store.theme}
            bigScreenMode={store.bigScreenMode}
            rightSidebarOpen={store.rightSidebarOpen}
            catalogSourceFilter={catalogSourceFilter}
            onCatalogSourceFilterChange={setCatalogSourceFilter}
            onToggleRightSidebar={toggleWorkbenchInspector}
            onSelectPlugin={(model,preset)=>void store.applyExternalState(model,preset,undefined,null)}
            onSelectExperiment={(expId)=>{
              const exp=getExperimentById(expId);
              if(!exp)return;
              void store.applyExternalState(exp.modelId,exp.presetId,undefined,exp.id);
              store.setLeftSidebarOpen(false);
            }}
            onSelectExternalSim={(extId)=>store.selectExternalSim(extId)}
            onOpen={() => store.setLeftSidebarOpen(true)}
            onClose={() => store.setLeftSidebarOpen(false)}
            onOpenCommandPalette={() => setCommandPaletteOpen(true)}
            onOpenTeachingPack={() => setTeachingPackOpen(true)}
            onOpenAnalysisLab={() => {
              setLabFrames(snapshotsGetterRef.current());
              setLabExperimentId(null);
              setAnalysisLabOpen(true);
            }}
            onOpenAiCopilot={() => setAiCopilotOpen(true)}
            onToggleTheme={store.toggleTheme}
            onToggleBigScreen={store.toggleBigScreenMode}
          />
        )}

        <section className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {store.activeExternalSimId ? (
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              <Suspense
                fallback={
                  <div className="flex h-full w-full items-center justify-center bg-slate-950 text-sm text-sky-300">
                    正在按需加载外部开源仿真舞台…
                  </div>
                }
              >
                <LazyExternalSimStage
                  externalSimId={store.activeExternalSimId}
                  theme={store.theme}
                  annotationOpen={store.annotationOpen}
                  fullscreenPresentation={store.fullscreenPresentation}
                  onToggleAnnotation={store.toggleAnnotation}
                  onToggleFullscreen={() => {
                    surface.request();
                    store.toggleFullscreenPresentation();
                  }}
                  onSwitchToNativeFallback={(nativeId) => void store.applyExternalState(nativeId)}
                  onSelectExternalSim={(extId) => store.selectExternalSim(extId)}
                />
              </Suspense>
              {store.annotationOpen && (
                <div className={`pointer-events-auto absolute inset-x-0 bottom-0 z-30 ${store.fullscreenPresentation ? 'top-0' : 'top-12'}`}>
                  <Suspense
                    fallback={
                      <div className="flex h-full w-full items-center justify-center bg-slate-950/70 text-amber-300 font-semibold">
                        正在加载离线 Excalidraw 板书层...
                      </div>
                    }
                  >
                    <LazyExcalidrawOverlay
                      modelId={store.activeExternalSimId.replace(/[:/]/g, '-')}
                      theme={store.theme}
                      simCanvasRef={{ current: null }}
                      onClose={store.toggleAnnotation}
                    />
                  </Suspense>
                </div>
              )}
            </div>
          ) : (
          <>
          <div data-testid="presentation-stage-layout" data-w01-stock-story={dockWaveSlopeStory ? "true" : undefined} inert={store.isBlackout} className={`relative flex min-h-0 min-w-0 flex-1 ${dockPresentationFormula ? "flex-row max-sm:flex-col portrait:flex-col" : "flex-col"}`}>
          <div data-testid="presentation-stage-area" className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          {!store.fullscreenPresentation && store.activeExperimentId && (() => {
            const activeExp = getExperimentById(store.activeExperimentId);
            if (!activeExp || activeExp.modelId !== plugin.meta.id) return null;
            return (
              <ExperimentBanner
                experiment={activeExp}
                activePresetId={store.activePresetId}
                theme={store.theme}
                onSelectPreset={(pid) => store.applyPreset(pid)}
                onDismiss={() => store.setActiveExperimentId(null)}
              />
            );
          })()}
          {isDeclarativeSvgModel(plugin.meta.id) ? (
            <Suspense
              fallback={
                <div className="flex min-h-0 flex-1 items-center justify-center bg-slate-950 text-sm text-sky-300">
                  正在加载物理场景…
                </div>
              }
            >
              <LazyDeclarativeHost
                plugin={plugin}
                params={store.params}
                activeLayers={store.activeLayers}
                isPlaying={store.isPlaying}
                playbackSpeed={store.playbackSpeed}
                poeMasked={store.poeMasked}
                theme={store.theme}
                autoFbdEnabled={store.autoFbdEnabled}
                oscilloscopeCollapsed={store.oscilloscopeCollapsed}
                presentationMode={store.fullscreenPresentation}
                rightSidebarOpen={store.rightSidebarOpen}
                resetViewNonce={store.resetViewNonce}
                resetNonce={store.resetNonce}
                stepOnceNonce={store.stepOnceNonce}
                paramContextEpoch={store.paramContextEpoch}
                actionCommand={actionCommand}
                onRequestPause={() => store.setPlaying(false)}
                onToggleOscilloscope={toggleWorkbenchScope}
                onUpdateParamsBatch={store.updateParamsBatch}
                onTelemetryUpdate={store.setTelemetry}
              />
            </Suspense>
          ) : (
          <SimulationStage
            plugin={plugin}
            params={store.params}
            activeLayers={store.activeLayers}
            isPlaying={store.isPlaying}
            playbackSpeed={store.playbackSpeed}
            strobeEnabled={store.strobeEnabled}
            poeMasked={store.poeMasked}
            theme={store.theme}
            measureTool={store.measureTool}
            autoFbdEnabled={store.autoFbdEnabled}
            fbdComponentsEnabled={store.fbdComponentsEnabled}
            activeFrameId={store.activeFrameId}
            view3dEnabled={store.view3dEnabled}
            oscilloscopeCollapsed={store.oscilloscopeCollapsed}
            presentationMode={store.fullscreenPresentation}
            rightSidebarOpen={store.rightSidebarOpen}
            resetViewNonce={store.resetViewNonce}
            resetNonce={store.resetNonce}
            lastParamEdit={store.lastParamEdit}
            paramContextEpoch={store.paramContextEpoch}
            stepOnceNonce={store.stepOnceNonce}
            actionCommand={actionCommand}
            scrubTime={store.scrubTime}
            canvasRefExternal={simCanvasRef}
            onResetView={store.triggerResetView}
            onToggleOscilloscope={toggleWorkbenchScope}
            onToggleMeasureTool={toggleMeasureTool}
            onUpdateParamsBatch={store.updateParamsBatch}
            onRegisterSnapshotsGetter={handleRegisterSnapshotsGetter}
            onScrubTime={store.setScrubTime}
            onTogglePoeMask={store.togglePoeMask}
            onTelemetryUpdate={store.setTelemetry}
            storyDeck={storyDeck}
            storyNavigationRef={storyNavigationRef}
            storyCameraCaptureRef={storyCameraCaptureRef}
            onStoryParams={store.syncStoryParams}
            onStoryBeat={store.setStoryBeat}
            onStoryFreeze={store.setAutoFreezeBadge}
            onStoryPlaying={(playing) => { if (!useClassroomStore.getState().isLessonTransitioning) { store.setScrubTime(null); store.setPlaying(playing); } }}
            onStoryFbd={(enabled) => { if (useClassroomStore.getState().autoFbdEnabled !== enabled) store.toggleAutoFbd(); }}
            onStoryFrame={store.setActiveFrameId}
            onStoryLayers={store.setStoryLayers}
            onStoryView3d={store.setView3d}
            onMorphProgress={(progress) => { morphProgressRef.current = progress; }}
            onWebGLFallback={() => useClassroomStore.getState().setView3d(false)}
          />
          )}

          {store.fullscreenPresentation && atomicStatic && <div id="pf-bohr-direct-editor-dock" className="pf-direct-editor-dock" aria-label="能级课堂局部参数" />}

          {store.fullscreenPresentation && (
            <>
              <div data-testid="fullscreen-title" className={`pointer-events-none z-20 text-slate-100 drop-shadow-lg ${reservePresentationTitle ? "relative order-first mt-4 mb-2 ml-[68px] shrink-0" : "absolute left-[68px] top-6"}`}
                style={{ maxWidth: hasPresentationFormula && !dockPresentationFormula
                  ? 'min(var(--pf-stage-title-cap, 620px), calc(100% - min(var(--pf-stage-formula-ideal, 320px), 38vw) - 108px))'
                  : 'min(var(--pf-stage-title-cap, 620px), calc(100% - 92px))' }}>
                <div className={`${wrapPortraitTitle ? (reservePresentationTitle && !portraitGeneratorLayout && !portraitTransformerLayout && plugin.meta.id !== 'mech-constrained-velocity' && !['mech-shm-resonance', 'modern-nuclear-recoil-decay', 'stse-em-devices-suite'].includes(plugin.meta.id) ? "whitespace-normal break-words [overflow-wrap:anywhere]" : "whitespace-normal break-words leading-tight [overflow-wrap:anywhere]") : "truncate"} text-2xl font-semibold tracking-tight`}>{storyDeck?.title ?? (plugin.meta.id === 'em-induction-double-rod' && store.params.rodMode === 'double' ? '电磁感应·双杆切割' : (plugin.meta.id==='em-3d-magnetic-fields'&&store.params.geometryType==='finite-solenoid'?'3D 电磁场 · 有限螺线管':plugin.meta.id==='builder-optics-ray'?OPTICS_TITLES[String(store.params.sceneMode)]:undefined) ?? WORKBENCH_TITLES[plugin.meta.id] ?? plugin.meta.title)}</div>
                <div className="mt-1 text-xs tracking-wide text-slate-400">{store.lessonPresentation ? (store.isLessonTransitioning ? '正在切换实验…' : (store.lessonPresentation.preview ? '单实验预览' : '整课演说')) : store.appMode === 'story' ? '分镜讲课模式' : '全屏课堂演说模式'}</div>
              </div>
              {laserPointer && !store.isBlackout && <div data-testid="stage-laser-pointer" aria-hidden="true" className="pointer-events-none absolute z-40 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500 shadow-[0_0_14px_5px_rgba(239,68,68,0.7)]" style={{ left: `${laserPointer.x * 100}%`, top: `${laserPointer.y * 100}%` }} />}
              {presenterError && <div role="status" className="absolute left-1/2 top-14 z-30 -translate-x-1/2 rounded-xl bg-slate-950 p-3 text-xs text-amber-300">{presenterError} {presenterSession && <a className="underline" href={buildPresenterWindowUrl(presenterSession, plugin.meta.id)} target="_blank" rel="noreferrer">手动打开副屏</a>}</div>}
              {store.lessonError && <div role="alert" className="absolute left-1/2 top-20 z-40 -translate-x-1/2 rounded-xl bg-slate-950 p-3 text-amber-300 text-sm">{store.lessonError} · 请退出后重新打开课件</div>}
            </>
          )}

          {store.annotationOpen && (
            <Suspense
              fallback={
                <div className="absolute inset-0 z-30 flex items-center justify-center bg-slate-950/70 text-amber-300 font-semibold">
                  正在加载离线 Excalidraw 板书层...
                </div>
              }
            >
              <LazyExcalidrawOverlay
                modelId={plugin.meta.id}
                theme={store.theme}
                simCanvasRef={simCanvasRef}
                onClose={store.toggleAnnotation}
              />
            </Suspense>
          )}
          </div>
              {store.fullscreenPresentation && hasPresentationFormula && (
                <div
                  ref={formulaRef}
                  data-testid="fullscreen-formula"
                  data-layout={dockPresentationFormula ? "docked" : "overlay"}
                  style={
                    portraitFlagshipDirectLayout
                      ? { marginTop: 4, ...formulaWidget.style }
                      : formulaWidget.modified
                        ? formulaWidget.style
                        : undefined
                  }
                  className={`pf-presentation-formula z-20 min-w-0 overflow-auto rounded-2xl border border-white/15 bg-slate-950/75 px-4 ${compactHohmannPortrait || portraitTransformerLayout || portraitInductionLayout || portraitQuantumLayout || portraitRutherfordLayout || portraitFusionLayout || portraitRollingLayout || portraitChaosLayout || portraitHalfLifeLayout || portraitCapacitorLayout ? "py-2" : "py-4"} text-slate-100 shadow-2xl backdrop-blur-xl ${dockPresentationFormula ? `relative m-2 ${densePresentationLayout ? "w-[min(320px,31vw)]" : "w-[min(320px,25vw)]"} max-w-[36%] max-h-[calc(100%-1rem)] shrink-0 self-start max-sm:mt-0 max-sm:w-auto max-sm:max-w-none ${(portraitTransformerLayout || portraitInductionLayout || portraitQuantumLayout || portraitRutherfordLayout || portraitFusionLayout || portraitRollingLayout || portraitHalfLifeLayout || portraitCapacitorLayout) ? 'max-sm:max-h-[18vh] portrait:max-h-[18vh]' : 'max-sm:max-h-[25vh] portrait:max-h-[25vh]'} max-sm:self-stretch portrait:mt-0 portrait:w-auto portrait:max-w-none portrait:self-stretch` : `absolute right-6 top-6 w-[min(320px,38vw)] ${plugin.meta.id === 'builder-circuit-mna' ? 'max-h-[84vh]' : 'max-h-[78vh]'}`}`}>
                  <Instrument>{sample => {
                    const highlightedReadOnly = highlightedFormulaId && !liveFormulas.some((spec) => spec.id === highlightedFormulaId)
    ? sample.formulaItems.filter((item) => item.id === highlightedFormulaId) : [];
                    const body = <>{liveFormulas.length ? <Suspense fallback={<KatexFormulaCard items={sample.formulaItems} compact compactReflow={stageTailMainReflow} showSubstituted={false} highlightedId={highlightedFormulaId} />}>
                    <LazyLiveFormulaCard key={`${plugin.meta.id}:${store.paramContextEpoch}`} specs={liveFormulas} params={store.params} schema={plugin.paramSchema} interactionFields={['builder-circuit-mna','circuit-dc-capacitor-mna','optics-wave-interference'].includes(plugin.meta.id)?plugin.getParamFields?.(store.params):undefined} highlightedId={highlightedFormulaId}
                      showPaintedSelector={plugin.meta.id === 'stse-em-devices-suite' && store.params.device === 'velocity-selector' && !store.view3dEnabled}
                      paintedSelector={sample.paintedSelector}
                      onBegin={(key) => store.beginLiveFormula(plugin.meta.id, key, store.paramContextEpoch)}
                      onChange={(key, value) => store.updateLiveFormula(plugin.meta.id, key, value, store.paramContextEpoch)}
                      onEnd={(key) => store.endLiveFormula(plugin.meta.id, key, store.paramContextEpoch)} />
                    {!e10CompactHero && plugin.meta.id === 'em-3d-magnetic-fields' && store.params.geometryType === 'finite-solenoid' && highlightedFormulaId !== 'local-helical-motion' && <KatexFormulaCard items={sample.formulaItems.filter(item => item.id === 'local-helical-motion')} compact showSubstituted={false} />}
                    {highlightedReadOnly.length > 0 && <KatexFormulaCard items={highlightedReadOnly} compact showSubstituted={false} highlightedId={highlightedFormulaId} />}
                  </Suspense> : <KatexFormulaCard items={sample.formulaItems} compact compactReflow={stageTailMainReflow} showSubstituted={false} highlightedId={highlightedFormulaId} />}
                  {!store.poeMasked && <StageFormulaReadouts key={plugin.meta.id} items={sample.formulaItems} compactReflowIds={stageTailReadoutIds} valuesMaxHeightClass={plugin.meta.id === 'builder-circuit-mna' && !dockPresentationFormula ? 'max-h-none' : undefined} />}</>;
                    return e10CompactHero ? <>
                      <div data-testid="e10-local-helical-hero">
                        <KatexFormulaCard items={sample.formulaItems.filter(item => item.id === 'local-helical-motion')} compact compactReflow showSubstituted={false} />
                      </div>
                      <details data-testid="e10-formula-detail" className="pf-e10-formula-detail">
                        <summary className="cursor-pointer select-none text-slate-200">定律与实时数值</summary>
                        <div className="mt-2">{body}</div>
                      </details>
                    </> : body;
                  }}</Instrument>
                  <WidgetControls
                    id="fullscreen-formula"
                    label="公式卡片"
                    corner="sw"
                    movePosition="top-center"
                    targetRef={formulaRef}
                  />
                </div>
              )}
          </div>
          {store.fullscreenPresentation && <>
              <Suspense fallback={null}>
                <LazyStoryStageHud deck={storyDeck} index={store.storyBeatIndex} blackout={store.isBlackout}
                  freezeBadge={store.autoFreezeBadge}
                  lessonProgress={store.lessonPresentation ? { index: store.lessonPresentation.index, count: store.lessonPresentation.document.segments.length, preview: store.lessonPresentation.preview, transitioning: store.isLessonTransitioning } : undefined}
                  onPrev={() => navigatePresentation('prev')}
                  onNext={() => navigatePresentation('next')} onGoTo={(index) => { if (!useClassroomStore.getState().isLessonTransitioning) storyNavigationRef.current?.goTo(index); }}
                  onUnblackout={store.toggleBlackout} />
              </Suspense>
              <div
                ref={stageControlsRef}
                data-testid="fullscreen-controls"
                style={stageControlsWidget.modified ? stageControlsWidget.style : undefined}
                inert={store.isBlackout}
                className={`z-30 flex items-center gap-1.5 rounded-full border border-white/15 bg-slate-950/80 p-2 text-slate-100 shadow-2xl backdrop-blur-2xl ${dockPresentationControls ? 'relative mx-auto my-1 max-w-full shrink-0 flex-wrap justify-center' : 'absolute bottom-6 left-1/2 -translate-x-1/2'} ${portraitDockedControls?'[&>button]:whitespace-nowrap [&>button]:shrink-0 max-sm:[&>button]:px-2 max-sm:gap-1 max-sm:p-1.5':''}` }>
                <button type="button" data-testid="btn-play-pause" disabled={store.isLessonTransitioning||clockLocked||projectileHalted} onClick={store.togglePlaying} aria-label={store.isPlaying ? '暂停' : '运行'} className="grid h-9 w-9 place-items-center rounded-full bg-sky-400 text-slate-950 hover:bg-sky-300 disabled:opacity-40 disabled:cursor-not-allowed">
                  {store.isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4 fill-current" />}
                </button>
                <button type="button" data-testid="btn-reset" disabled={store.isLessonTransitioning} onClick={resetPresentation} className="grid h-9 w-9 place-items-center rounded-full text-slate-200 hover:bg-white/10" aria-label="复位" title="复位"><RotateCcw className="h-4 w-4" /></button>
                {has3dView && (
                  <button type="button" data-testid="btn-view-3d-fullscreen" onClick={store.toggleView3d} className="rounded-full px-3 py-2 text-xs hover:bg-white/10">
                    {store.view3dEnabled ? '2D 剖面' : '3D 空间'}
                  </button>
                )}
                {(() => {
                  const secondaryActions = <>{v2Plugin.getForceVectors && (
                  <button type="button" data-testid="btn-stage-fbd" aria-pressed={store.autoFbdEnabled && !store.view3dEnabled}
                    title="切换二维受力图" className={`rounded-full px-3 py-2 text-xs hover:bg-white/10 ${store.autoFbdEnabled && !store.view3dEnabled ? 'bg-sky-400/20 text-sky-200' : ''}`}
                    onClick={() => {
                      if (store.view3dEnabled) { store.setView3d(false); if (!store.autoFbdEnabled) store.toggleAutoFbd(); }
                      else store.toggleAutoFbd();
                    }} aria-label="受力">受力</button>
                )}
                {store.appMode === 'story' && decks.length > 1 && <select aria-label="选择教学分镜" data-testid="story-deck-select" value={store.activeDeckId ?? ''}
                  onChange={(event) => store.setAppMode('story', event.target.value)}
                  className="max-w-[140px] rounded-full bg-slate-800 px-2 py-1 text-xs text-slate-100">
                  {decks.map((deck) => <option key={deck.id} value={deck.id}>{deck.title}</option>)}
                </select>}
                {!store.lessonPresentation && <button type="button" data-testid="btn-toggle-story" aria-label={store.appMode === 'story' ? '自由演说' : '分镜讲课'} title={store.appMode === 'story' ? '自由演说' : '分镜讲课'} disabled={!decks.length} onClick={() => store.setAppMode(store.appMode === 'story' ? 'stage' : 'story', decks[0]?.id)} className="rounded-full px-3 py-2 text-xs hover:bg-white/10 disabled:opacity-40">
                  {store.appMode === 'story' ? '自由演说' : '分镜讲课'}
                </button>}
                <button type="button" data-testid="btn-stage-model-guide" aria-label="模型简介" title="查看当前模型简介与预设说明" onClick={() => setModelGuideOpen((open) => !open)} className="rounded-full px-3 py-2 text-xs hover:bg-white/10">简介</button>
                <button type="button" data-testid="btn-stage-blackout" aria-label="黑屏" title="黑屏" onClick={store.toggleBlackout} className="rounded-full px-3 py-2 text-xs hover:bg-white/10">黑屏</button>
                <button type="button" data-testid="btn-presenter" aria-label="副屏" title="副屏" disabled={store.isLessonTransitioning} onClick={openPresenter} className="rounded-full px-3 py-2 text-xs hover:bg-white/10">副屏</button></>;
                  return e10CompactHero ? (
                    <details data-testid="e10-more-stage-tools" className="pf-e10-stage-tools relative">
                      <summary aria-label="更多演示工具" title="更多演示工具" className="grid cursor-pointer place-items-center rounded-full hover:bg-white/10"><Wrench aria-hidden="true" /></summary>
                      <div className="pf-e10-stage-tool-menu rounded-xl border border-white/15 bg-slate-950/95 p-2 shadow-xl backdrop-blur-xl"
                        onClick={event=>{if((event.target as HTMLElement).closest('button:not(:disabled)')){const detail=event.currentTarget.closest('details');if(detail)detail.open=false;}}}>
                        {secondaryActions}
                      </div>
                    </details>
                  ) : secondaryActions;
                })()}
                <button type="button" data-testid="btn-exit-fullscreen-speech" aria-label="退出全屏" title={surface.mode==='window'?'当前为窗口演说 · 退出演说':'退出全屏'} onClick={store.toggleFullscreenPresentation} className="rounded-full border border-white/10 px-3 py-2 text-xs hover:bg-white/10">{e10CompactHero ? <Minimize2 aria-hidden="true" /> : surface.mode==='window'?'退出演说':'退出全屏'}</button>
                <WidgetControls
                  id="fullscreen-controls"
                  label="演说控制栏"
                  corner="ne"
                  movePosition="top-center"
                  targetRef={stageControlsRef}
                />
              </div>
          </>}
          </>
          )}
        </section>

        {!store.activeExternalSimId && store.rightSidebarOpen && !store.fullscreenPresentation && (
          <Instrument>{sample => <RightControlPanel
            plugin={plugin}
            activePresetId={store.activePresetId}
            params={store.params}
            activeLayers={store.activeLayers}
            telemetry={sample}
            onApplyPreset={store.applyPreset}
            onUpdateParam={handleParamUpdate}
            onToggleLayer={store.toggleLayer}
            onTriggerAction={(id) => {
              const cur = useClassroomStore.getState();
              setActionCommand((prev) => ({
                modelId: cur.selectedPluginId,
                epoch: cur.paramContextEpoch,
                id,
                nonce: (prev?.nonce ?? 0) + 1,
              }));
            }}
            onClose={() => {store.setRightSidebarOpen(false);toolsHomeRef.current?.focus({preventScroll:true});}}
          />}</Instrument>
        )}
      </main>

      {teachingPackOpen && (
        <Suspense fallback={<div role="status" className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 text-sky-300 font-semibold">正在按需加载教研导学案...</div>}>
        <LazyTeachingPackDrawer
          modelId={plugin.meta.id}
          onLoadPreset={(presetId, enablePoeMask) => {
            store.applyPreset(presetId);
            if (enablePoeMask && !store.poeMasked) {
              store.togglePoeMask();
            } else if (!enablePoeMask && store.poeMasked) {
              store.togglePoeMask();
            }
          }}
          onClose={() => setTeachingPackOpen(false)}
        />
        </Suspense>
      )}

      {analysisLabOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 text-sky-300 font-semibold">
              正在按需加载数据分析实验室...
            </div>
          }
        >
          <LazyAnalysisLabDrawer
            plugin={plugin}
            params={store.params}
            frames={labFrames}
            poeMasked={store.poeMasked}
            captureInterval={()=>{
              store.setPlaying(false);
              return snapshotsGetterRef.current();
            }}
            locateInterval={f=>{
              const current=useClassroomStore.getState();
              if(current.isPlaying||current.poeMasked||current.isLessonTransitioning||
                !snapshotsGetterRef.current().some(r=>r.t===f.t&&r.state===f.state&&r.context===f.context)) return false;
              current.setScrubTime(f.t);
              setAnalysisLabOpen(false);setLabExperimentId(null);setLabIntentBaseline(null);
              return true;
            }}
            theme={store.theme}
            onScrubTime={store.setScrubTime}
            initialExperimentId={labExperimentId}
            intentBaseline={labIntentBaseline}
            onOpenIntentSource={text=>{setAnalysisLabOpen(false);setLabExperimentId(null);setLabIntentBaseline(null);setAiEvidenceText(text);setAiEvidenceRevision(n=>n+1);setAiCopilotOpen(true);}}
            onClose={() => {setAnalysisLabOpen(false);setLabExperimentId(null);setLabIntentBaseline(null);}}
          />
        </Suspense>
      )}

      {commandPaletteOpen && !store.fullscreenPresentation && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 text-sky-300 font-semibold">
              正在加载全局索引与 Vault 资产库...
            </div>
          }
        >
          <LazyCommandPalette
            currentModelId={plugin.meta.id}
            currentModelTitle={plugin.meta.title}
            currentParams={store.params}
            currentLayers={store.activeLayers}
            currentFrameId={store.activeFrameId}
            currentPresetId={store.activePresetId}
            onCaptureStoryCamera={(modelId, frameId) => storyCameraCaptureRef.current?.(modelId, frameId) ?? null}
            onSelectModelPreset={(modelId, presetId, overrideParams) => {
              if (modelId.startsWith('ext:')) {
                store.selectExternalSim(modelId);
                return;
              }
              void store.applyExternalState(modelId, presetId, overrideParams, null);
            }}
            onOpenCatalogExperiment={(expId) => {
              const exp = getExperimentById(expId);
              if (!exp) return;
              void store.applyExternalState(exp.modelId, exp.presetId, undefined, exp.id);
            }}
            onOpenExperiment={id=>{setLabFrames(snapshotsGetterRef.current());setLabExperimentId(id);setLabIntentBaseline(null);setAnalysisLabOpen(true);}}
            onOpenIntentEvidence={text=>{setAiEvidenceText(text);setAiEvidenceRevision(n=>n+1);setAiCopilotOpen(true);}}
            onLaunchLesson={async (document, previewSegmentId) => {
              const started = await useClassroomStore.getState().startLesson(document, previewSegmentId);
              if (!started && useClassroomStore.getState().lessonError) throw new Error(useClassroomStore.getState().lessonError!);
              if (started) setToolsOpen(false);
              return started;
            }}
            onClose={() => setCommandPaletteOpen(false)}
          />
        </Suspense>
      )}

      {exportStudioOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/70 text-amber-300 font-semibold">
              正在按需加载试卷矢量配图与媒体导出工坊...
            </div>
          }
        >
          <LazyExportStudioDrawer
            plugin={plugin}
            params={store.params}
            activeLayers={store.activeLayers}
            simCanvasRef={simCanvasRef}
            getSnapshotStates={() =>
              snapshotsGetterRef.current().map((s) => ({ t: s.t, state: s.state ?? null }))
            }
            onClose={() => setExportStudioOpen(false)}
          />
        </Suspense>
      )}

      {aiCopilotOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 text-sky-300 font-semibold">
              正在加载 AI 逆向建模与物理防幻觉审计台...
            </div>
          }
        >
          <LazyAiCopilotDrawer
            key={aiEvidenceRevision}
            initialEvidenceText={aiEvidenceText}
            onOpenAnalysis={openIntentAnalysis}
            onApplyScene={(modelId, presetId, params) =>
              store.applyExternalState(modelId, presetId, params)
            }
            onClose={() => {setAiCopilotOpen(false);setAiEvidenceText(null);}}
          />
        </Suspense>
      )}

      {modelGuideOpen && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 text-sky-300 font-semibold">
              正在加载模型简介...
            </div>
          }
        >
          <LazyModelGuideDrawer
            plugin={plugin}
            params={store.params}
            activePresetId={store.activePresetId}
            storyDeckCount={decks.length}
            onApplyPreset={(presetId) => store.applyPreset(presetId)}
            onClose={() => setModelGuideOpen(false)}
          />
        </Suspense>
      )}
    </div>
  );
};

/** Resolve a direct classroom link before mounting a *physics* stage. Otherwise
 * a genuinely different default experiment can paint, collect teacher data and
 * expose the wrong controls while the named lazy model is still arriving. */
function RequestedClassroom({model,preset,experimentId}:{model:string; preset:string|undefined; experimentId?:string}) {
  const [readiness,setReadiness]=useState<0|1|2>(0);
  useEffect(()=>{
    let mounted=true;
    void Promise.resolve(useClassroomStore.getState().applyExternalState(model,preset,undefined,experimentId ?? null)).then(
      ()=>{if(mounted){
        const current=useClassroomStore.getState();
        setReadiness(!current.selectionFailure&&current.loadedPlugin.meta.id===resolveCanonicalModelId(model)&&
          (preset===undefined||current.activePresetId===preset)?1:2);
      }},
      ()=>{if(mounted)setReadiness(2);}
    );
    return ()=>{mounted=false;};
  },[model,preset,experimentId]);
  if(readiness===1)return <ClassroomApp />;
  const issue=useClassroomStore.getState().selectionFailure?.kind;
  return <div role={readiness===2?'alert':'status'} className="grid h-screen place-items-center">{readiness===2?
    <div className="space-y-4 p-6 text-center">
      <p>{issue==='stale'?'链接中的课堂预设不存在，未打开其他预设。':issue==='missing'?'链接中的实验不存在。':'实验未载入，请检查网络后重试。'}</p>
      <div className="flex justify-center gap-5 underline">
        {issue==='stale'&&<a href={location.pathname+'?model='+encodeURIComponent(model)}>打开该模型的默认预设</a>}
        {issue==='unavailable'&&<button type="button" onClick={()=>location.reload()}>重新载入</button>}
        <a href={location.pathname}>返回工作台</a>
      </div>
    </div>:'正在打开所选实验…'}</div>;
}

function RequestedExternalClassroom({ extId }: { extId: string }) {
  useLayoutEffect(() => {
    useClassroomStore.getState().selectExternalSim(extId);
  }, [extId]);
  return <ClassroomApp />;
}

export const App: React.FC = () => {
  const route = resolveStartupRoute(window.location.search);
  if (route.kind === 'presenter') {
    return <Suspense fallback={<div className="grid h-screen place-items-center bg-slate-950 text-sky-300">正在加载教师副屏…</div>}>
      <LazyPresenterView sessionId={route.sessionId} />
    </Suspense>;
  }
  if (route.kind === 'error') {
    return <div role="alert" className="grid h-screen place-items-center"><p>{route.message}<a href={location.pathname}>返回工作台</a></p></div>;
  }
  if (route.kind === 'native') {
    return <RequestedClassroom key={route.modelId + '|' + (route.presetId ?? '') + '|' + (route.experimentId ?? '')} model={route.modelId} preset={route.presetId} experimentId={route.experimentId} />;
  }
  if (route.kind === 'external') {
    return <RequestedExternalClassroom key={route.extId} extId={route.extId} />;
  }
  return <ClassroomApp />;
};

export default App;

