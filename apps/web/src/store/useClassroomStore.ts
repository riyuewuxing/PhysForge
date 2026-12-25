import { prepareLessonLabels } from './lessonLabels.js';
import { clockLockedFor } from '../stage/clockPolicy.js';
import { isDirectObservationPatch } from '../stage/directObservation.js';
import { create } from 'zustand';
import type { LessonDocumentV1 } from '@physforge/workspace-vault';
import {
  checkedControlEdits,
  computeChangedParamKeys,
  resolvePluginParams,
  isSimulationPluginV3,
  type StoryDeck,
  type FormulaDisplayItem,
  type InvariantReport,
  type ParamEditMeta,
  type ParamRecord,
  type ParamValue,
  type PhysicsEvent
} from '@physforge/sim-sdk';
import {
  loadSimulationById,
  resolveCanonicalModelId,
  type AnySimulationPlugin
} from '@physforge/simulations/catalog';
import { emInductionDoubleRodPlugin } from '@physforge/simulations/em-induction-double-rod';
import { CommandStack } from '../stage/CommandStack.js';
import type { MeasureToolKind } from '../stage/RulerToolboxOverlay.js';

export type ClassroomTheme = 'chalkboard' | 'projector';
export type AppMode = 'studio' | 'stage' | 'story';
export type PresentationCommand = 'next' | 'prev' | 'play-toggle' | 'blackout' | 'mirror' | 'exit';

export function resolvePresentationHotkey(mode: AppMode, key: string): PresentationCommand | null {
  if (mode === 'studio') return null;
  if (key === 'Escape') return 'exit';
  if (key.toLowerCase() === 'b' || key === '.') return 'blackout';
  if (key.toLowerCase() === 'f') return 'play-toggle';
  if (key.toLowerCase() === 'm') return 'mirror';
  if (key === ' ') return mode === 'story' ? 'next' : 'play-toggle';
  if (mode === 'story') {
    if (key === 'ArrowRight' || key === 'PageDown') return 'next';
    if (key === 'ArrowLeft' || key === 'PageUp') return 'prev';
  }
  return null;
}

/** Legacy plugins inherit real preset-based beats, never fabricated observables. */
export function getStoryDecks(plugin: AnySimulationPlugin, lessonDeck?: StoryDeck | null): readonly StoryDeck[] {
  if (lessonDeck?.modelId === plugin.meta.id && lessonDeck.beats.length) return [lessonDeck];
  if (isSimulationPluginV3(plugin) && plugin.storyDecks?.length) {
    const authored = plugin.storyDecks.filter((deck) => deck.modelId === plugin.meta.id && deck.beats.length > 0);
    if (authored.length) return authored;
  }
  if (!plugin.presets.length) return [];
  return [{
    id: `${plugin.meta.id}:presets`, modelId: plugin.meta.id, title: plugin.meta.title,
    beats: plugin.presets.map((preset) => ({
      id: preset.id, title: preset.name, caption: preset.name,
      speakerNotes: preset.curriculumNotes ?? preset.description,
      paramPatch: resolvePluginParams(plugin.paramSchema, preset.params),
      paramTweenMs: 0, simAction: 'reset-pause',
      layerOverrides: { visibleLayerIds: getDefaultLayers(plugin, preset.visibleLayers) }
    }))
  }];
}

export interface TelemetrySummary {
  t: number;
  observables: Record<string, number>;
  events: PhysicsEvent[];
  invariants: InvariantReport[];
  formulaItems: FormulaDisplayItem[];
  /** S02 flat velocity-selector parameters from the same state actually painted by Canvas. */
  paintedSelector?: { eFieldVPerM: number; bFieldT: number };
}

const paramCommandStack = new CommandStack(50);
let liveFormulaGesture: { modelId: string; key: string; epoch: number; before: ParamRecord } | null = null;

type LessonReturnState = Pick<ClassroomStore, 'loadedPlugin' | 'activePresetId' | 'params' | 'activeLayers' | 'activeFrameId' | 'view3dEnabled' | 'oscilloscopeCollapsed' | 'autoFbdEnabled' | 'poeMasked' | 'strobeEnabled' | 'measureTool' | 'annotationOpen' | 'rightSidebarOpen' | 'leftSidebarOpen' | 'playbackSpeed'>;
export interface LessonPresentation {
  document: LessonDocumentV1;
  index: number;
  preview: boolean;
  deck: StoryDeck;
  origin: LessonReturnState;
}
interface ClassroomStore {
  selectedPluginId: string;
  activeExternalSimId: string | null;
  activeExperimentId: string | null;
  rightSidebarBeforeExternal: boolean | null;
  loadedPlugin: AnySimulationPlugin;
  isLoadingPlugin: boolean;
  selectionFailure: {kind:'unavailable'|'missing'|'stale'; retry:()=>void} | null;
  dismissSelectionFailure: () => void;
  lessonPresentation: LessonPresentation | null;
  isLessonTransitioning: boolean;
  lessonError: string | null;
  activePresetId: string | null;
  params: ParamRecord;
  activeLayers: string[];
  isPlaying: boolean;
  playbackSpeed: number;
  strobeEnabled: boolean;
  poeMasked: boolean;
  theme: ClassroomTheme;
  bigScreenMode: boolean;
  fullscreenPresentation: boolean;
  appMode: AppMode;
  isBlackout: boolean;
  activeDeckId: string | null;
  storyBeatIndex: number;
  /** Changes only at a lesson/experiment context boundary, not on every drag sample. */
  paramContextEpoch: number;
  autoFreezeBadge: string | null;
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  oscilloscopeCollapsed: boolean;
  annotationOpen: boolean;
  measureTool: MeasureToolKind;
  autoFbdEnabled: boolean;
  fbdComponentsEnabled: boolean;
  activeFrameId: string;
  view3dEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  resetViewNonce: number;
  resetNonce: number;
  lastParamEdit: ParamEditMeta | null;
  stepOnceNonce: number;
  scrubTime: number | null;
  telemetry: TelemetrySummary;

  startLesson: (document: LessonDocumentV1, previewSegmentId?: string) => Promise<boolean>;
  navigateLesson: (delta: -1 | 1) => Promise<boolean>;
  selectPlugin: (pluginId: string) => Promise<void> | void;
  selectExternalSim: (externalSimId: string | null) => void;
  setActiveExperimentId: (experimentId: string | null) => void;
  applyPreset: (presetId: string) => void;
  applyExternalState: (
    pluginId: string,
    presetId?: string,
    overrideParams?: ParamRecord,
    experimentId?: string | null
  ) => Promise<void> | void;
  updateParam: (key: string, value: number | boolean | string) => void;
  updateParamsBatch: (patch: Record<string, ParamValue>, label?: string) => void;
  undoParam: () => void;
  redoParam: () => void;
  toggleLayer: (layerId: string) => void;
  setPlaying: (playing: boolean) => void;
  togglePlaying: () => void;
  setPlaybackSpeed: (speed: number) => void;
  toggleStrobe: () => void;
  togglePoeMask: () => void;
  setTheme: (theme: ClassroomTheme) => void;
  toggleTheme: () => void;
  toggleBigScreenMode: () => void;
  toggleFullscreenPresentation: () => void;
  setAppMode: (mode: AppMode, deckId?: string) => void;
  toggleBlackout: () => void;
  setStoryBeat: (index: number) => void;
  setAutoFreezeBadge: (badge: string | null) => void;
  syncStoryParams: (modelId: string, params: ParamRecord) => void;
  setStoryLayers: (modelId: string, layerIds: readonly string[]) => void;
  beginLiveFormula: (modelId: string, key: string, epoch: number) => void;
  updateLiveFormula: (modelId: string, key: string, value: number, epoch: number) => void;
  endLiveFormula: (modelId: string, key: string, epoch: number) => void;
  setLeftSidebarOpen: (open: boolean) => void;
  setRightSidebarOpen: (open: boolean) => void;
  setOscilloscopeCollapsed: (collapsed: boolean) => void;
  toggleAnnotation: () => void;
  setMeasureTool: (tool: MeasureToolKind) => void;
  toggleAutoFbd: () => void;
  toggleFbdComponents: () => void;
  setActiveFrameId: (frameId: string) => void;
  toggleView3d: () => void;
  setView3d: (enabled: boolean) => void;
  triggerResetView: () => void;
  triggerReset: () => void;
  triggerStepOnce: () => void;
  setScrubTime: (t: number | null) => void;
  setTelemetry: (summary: TelemetrySummary) => void;
}

function w01ModeLayerTransition(modelId: string, before: unknown, after: unknown, activeLayers: string[]): { activeLayers?: string[] } {
  if (modelId !== 'wave-vibration-coupling' || before === after) return {};
  const coreFor = (mode: unknown) => mode === 'interference' ? 'interferenceField' : mode === 'doppler' ? 'dopplerFronts' : 'waveform';
  const core = coreFor(after);
  if (coreFor(before) === core || activeLayers.includes(core)) return {};
  return { activeLayers: [...activeLayers, core] };
}

function getDefaultLayers(plugin: AnySimulationPlugin, visibleLayers?: string[]): string[] {
  if (visibleLayers && visibleLayers.length > 0) {
    return [...visibleLayers];
  }
  return plugin.layers.filter((l) => l.defaultVisible).map((l) => l.id);
}

const NON_TIME_SERIES_MODEL_IDS = new Set([
  'builder-optics-ray',
  'optics-wave-interference',
  'mech-dynamic-equilibrium',
  'mech-constrained-velocity',
  'exp-electrical-error-lab',
  'em-transformer-grid',
  'gk-em-particle-magnetic-boundary',
  'gk-mech-instant-cut-acceleration',
  'junior-plane-mirror',
  'junior-pulley-system',
  'junior-liquid-pressure',
  'junior-series-parallel',
  'junior-ohms-law',
  'gk-optics-thin-lens-mirror-combo',
  'tb-b1-force-composition',
  'gk-em-dynamic-circuit-bridge',
]);

export function isNonTimeSeriesModel(modelId: string, params: ParamRecord): boolean {
  if (NON_TIME_SERIES_MODEL_IDS.has(modelId)) return true;
  if (modelId === 'junior-buoyancy-archimedes') return params.mode !== 'free';
  if(modelId==='exp-mechanics-error-lab')return params.scenario==='synthetic-tape';
  if(modelId==='thermo-piston-gas-laws')return params.mode!=='stop-pin-cylinder';
  if(modelId==='thermo-cycles-kinetic-md')return params.mode!=='kinetic-md-box';
  if(modelId==='modern-photoelectric-compton')return true;
  if(modelId==='comp-relativity-quantum-tunneling')return params.mode==='minkowski-relativity';
  if(modelId==='modern-rutherford-bohr')return params.mode==='bohr';
  if (modelId === 'circuit-dc-capacitor-mna' || modelId === 'builder-circuit-mna') {
    const dynamicTopologies = new Set(['rc-transient', 'rc-bridge-charge']);
    return !dynamicTopologies.has(String(params.topology ?? ''));
  }
  return false;
}

const initialPlugin = emInductionDoubleRodPlugin as unknown as AnySimulationPlugin;
const initialPreset = initialPlugin.presets.find((preset) => preset.id === 'single-rod-battery-drive')
  ?? initialPlugin.presets[0]
  ?? null;
const initialParams = resolvePluginParams(initialPlugin.paramSchema, initialPreset?.params);
const pluginCache = new Map<string, AnySimulationPlugin>([[initialPlugin.meta.id, initialPlugin]]);
let pluginSelectionSeq = 0;

async function loadClassroom(id:string) {
  const [loaded] = await Promise.all([loadSimulationById(id), prepareLessonLabels()]);
  return loaded;
}

function applyLoadedPluginState(
  set: (fn: (state: ClassroomStore) => Partial<ClassroomStore>) => void,
  plugin: AnySimulationPlugin,
  presetId?: string,
  overrideParams?: ParamRecord,
  experimentId?: string | null
): void {
  const preset = presetId
    ? plugin.presets.find((p) => p.id === presetId) ?? null
    : plugin.presets[0] ?? null;
  const mergedOverrides = overrideParams ?? preset?.params;
  const params = resolvePluginParams(plugin.paramSchema, mergedOverrides);
  // A named preset describes its authored parameters, not arbitrary overrides.
  // Preserve the existing parameter and layer initialization contract.
  const presetParams = preset ? resolvePluginParams(plugin.paramSchema, preset.params) : null;
  const activePresetId = preset && presetParams
    && plugin.paramSchema.every(field => params[field.key] === presetParams[field.key])
    ? preset.id : null;
  liveFormulaGesture = null;
  set((s) => ({
    selectedPluginId: plugin.meta.id,
    activeExternalSimId: null,
    activeExperimentId: experimentId === undefined ? null : experimentId,
    rightSidebarOpen: s.activeExternalSimId !== null ? (s.rightSidebarBeforeExternal ?? true) : s.rightSidebarOpen,
    rightSidebarBeforeExternal: null,
    loadedPlugin: plugin,
    isLoadingPlugin: false,
    selectionFailure: null,
    lessonPresentation: null,
    isLessonTransitioning: false,
    lessonError: null,
    telemetry: { t: 0, observables: {}, events: [], invariants: [], formulaItems: [] },
    activePresetId,
    params,
    activeLayers: getDefaultLayers(plugin, preset?.visibleLayers),
    isPlaying: false,
    appMode: s.appMode === 'story' ? 'stage' : s.appMode,
    activeDeckId: null,
    storyBeatIndex: -1,
    paramContextEpoch: s.paramContextEpoch + 1,
    autoFreezeBadge: null,
    isBlackout: false,
    leftSidebarOpen: false,
    oscilloscopeCollapsed: isNonTimeSeriesModel(plugin.meta.id, params),
    scrubTime: null,
    activeFrameId: 'ground',
    view3dEnabled: (plugin as { renderMode?: string }).renderMode === 'three3d',
    canUndo: paramCommandStack.canUndo(plugin.meta.id),
    canRedo: paramCommandStack.canRedo(plugin.meta.id),
    resetViewNonce: s.resetViewNonce + 1,
    resetNonce: s.resetNonce + 1,
    lastParamEdit: { modelId: plugin.meta.id, resetNonce: s.resetNonce + 1, source: 'load', changedKeys: [] }
  }));
}

type ClassroomSet = (update: (state: ClassroomStore) => Partial<ClassroomStore>) => void;
function captureLessonReturnState(s: ClassroomStore): LessonReturnState {
  return { loadedPlugin: s.loadedPlugin, activePresetId: s.activePresetId, params: { ...s.params },
    activeLayers: [...s.activeLayers], activeFrameId: s.activeFrameId, view3dEnabled: s.view3dEnabled,
    oscilloscopeCollapsed: s.oscilloscopeCollapsed, autoFbdEnabled: s.autoFbdEnabled, poeMasked: s.poeMasked,
    strobeEnabled: s.strobeEnabled, measureTool: s.measureTool, annotationOpen: s.annotationOpen,
    rightSidebarOpen: s.rightSidebarOpen, leftSidebarOpen: s.leftSidebarOpen, playbackSpeed: s.playbackSpeed };
}

/** A segment activation is one atomic store update after all asynchronous
 * dependencies resolve. A superseded load can never commit its scene. */
async function activateLessonSegment(set: ClassroomSet, document: LessonDocumentV1, index: number,
  preview: boolean, origin: LessonReturnState, seq: number): Promise<boolean> {
  const segment = document.segments[index];
  if (!segment) throw new Error('课件实验不存在。');
  const { buildLessonRunDeck } = await import('../lessons/lessonEditing.js');
  let plugin = pluginCache.get(segment.scene.modelId);
  if (!plugin) {
    plugin = await loadClassroom(segment.scene.modelId);
    if (!plugin || plugin.meta.id !== segment.scene.modelId) throw new Error('课件模型无法加载。');
    pluginCache.set(plugin.meta.id, plugin);
  }
  if (seq !== pluginSelectionSeq) return false;
  const scene = segment.scene;
  const deck = buildLessonRunDeck(segment, 'lesson-run:' + crypto.randomUUID());
  applyLoadedPluginState(update => set(state => ({
    ...update(state),
    lessonPresentation: { document, index, preview, deck, origin },
    isLessonTransitioning: false, lessonError: null,
    // A teacher may prepare the next experiment behind the blackout. Only an explicit reveal or exit clears it.
    isBlackout: state.appMode !== 'studio' && state.isBlackout,
    appMode: 'story', fullscreenPresentation: true, activeDeckId: deck.id,
    activeLayers: scene.visibleLayers === undefined ? getDefaultLayers(plugin!) : [...scene.visibleLayers],
    activeFrameId: scene.activeFrameId ?? 'ground',
    view3dEnabled: (scene.activeFrameId === undefined || scene.activeFrameId === 'ground') && (plugin as {renderMode?: string}).renderMode === 'three3d',
    isPlaying: false, strobeEnabled: false, poeMasked: false, autoFbdEnabled: false,
    annotationOpen: false, measureTool: 'none', canUndo: false, canRedo: false, playbackSpeed: 1
  })), plugin, scene.presetId, scene.params);
  return true;
}

export const useClassroomStore = create<ClassroomStore>((set, get) => ({
  selectedPluginId: initialPlugin.meta.id,
  activeExternalSimId: null,
  activeExperimentId: null,
  rightSidebarBeforeExternal: null,
  loadedPlugin: initialPlugin,
  isLoadingPlugin: false,
  selectionFailure: null,
  dismissSelectionFailure: () => set({selectionFailure:null}),
  lessonPresentation: null,
  isLessonTransitioning: false,
  lessonError: null,
  activePresetId: initialPreset?.id ?? null,
  params: initialParams,
  activeLayers: getDefaultLayers(initialPlugin, initialPreset?.visibleLayers),
  isPlaying: false,
  playbackSpeed: 1,
  strobeEnabled: false,
  poeMasked: false,
  theme: 'chalkboard',
  bigScreenMode: false,
  fullscreenPresentation: false,
  appMode: 'studio',
  isBlackout: false,
  activeDeckId: null,
  storyBeatIndex: -1,
  paramContextEpoch: 0,
  autoFreezeBadge: null,
  leftSidebarOpen: false,
  rightSidebarOpen: true,
  oscilloscopeCollapsed: false,
  annotationOpen: false,
  measureTool: 'none',
  autoFbdEnabled: false,
  fbdComponentsEnabled: true,
  activeFrameId: 'ground',
  view3dEnabled: false,
  canUndo: false,
  canRedo: false,
  resetViewNonce: 0,
  resetNonce: 0,
  lastParamEdit: null,
  stepOnceNonce: 0,
  scrubTime: null,
  telemetry: {
    t: 0,
    observables: {},
    events: [],
    invariants: [],
    formulaItems: []
  },

  startLesson: async (raw, previewSegmentId) => {
    const current = get();
    if (current.isLessonTransitioning || current.appMode !== 'studio') return false;
    const seq = ++pluginSelectionSeq;
    const origin = captureLessonReturnState(current);
    set({ isLessonTransitioning: true, isLoadingPlugin: true, isPlaying: false, lessonError: null });
    try {
      const { validateLessonForUse } = await import('../lessons/lessonValidation.js');
      const document = await validateLessonForUse(raw);
      const index = previewSegmentId === undefined ? 0 : document.segments.findIndex(segment => segment.id === previewSegmentId);
      if (seq !== pluginSelectionSeq) return false;
      return await activateLessonSegment(set, document, index, previewSegmentId !== undefined, origin, seq);
    } catch (error) {
      if (seq === pluginSelectionSeq) set({ isLessonTransitioning: false, isLoadingPlugin: false, lessonError: error instanceof Error ? error.message : String(error) });
      return false;
    }
  },
  navigateLesson: async (delta) => {
    const current = get();
    const run = current.lessonPresentation;
    if (!run || run.preview || current.isLessonTransitioning || current.appMode !== 'story') return false;
    const index = run.index + delta;
    if (index < 0 || index >= run.document.segments.length) return false;
    const seq = ++pluginSelectionSeq;
    // Tear down the old runner before a slow model import can complete.
    set({ isLessonTransitioning: true, isLoadingPlugin: true, isPlaying: false,
      appMode: 'stage', activeDeckId: null, storyBeatIndex: -1, autoFreezeBadge: null,
      paramContextEpoch: current.paramContextEpoch + 1, lessonError: null });
    try {
      return await activateLessonSegment(set, run.document, index, false, run.origin, seq);
    } catch (error) {
      if (seq === pluginSelectionSeq) set({ isLessonTransitioning: false, isLoadingPlugin: false,
        lessonError: error instanceof Error ? error.message : String(error) });
      return false;
    }
  },

  selectPlugin: pluginId => get().applyExternalState(pluginId),

  setActiveExperimentId: (experimentId) => set({ activeExperimentId: experimentId }),

  selectExternalSim: (externalSimId) => {
    if (!externalSimId) {
      set((s) => ({
        activeExternalSimId: null,
        rightSidebarOpen: s.rightSidebarBeforeExternal ?? true,
        rightSidebarBeforeExternal: null,
        annotationOpen: false,
      }));
      return;
    }
    ++pluginSelectionSeq;
    set((s) => ({
      activeExternalSimId: externalSimId,
      activeExperimentId: null,
      rightSidebarBeforeExternal: s.activeExternalSimId === null ? s.rightSidebarOpen : s.rightSidebarBeforeExternal,
      rightSidebarOpen: false,
      leftSidebarOpen: false,
      isPlaying: false,
      isLoadingPlugin: false,
      selectionFailure: null,
      lessonPresentation: null,
      isLessonTransitioning: false,
      lessonError: null,
      activeDeckId: null,
      storyBeatIndex: -1,
      appMode: s.fullscreenPresentation ? 'stage' : 'studio',
      annotationOpen: false,
      isBlackout: false,
    }));
  },

  applyPreset: (presetId) => {
    const cur = get();
    const plugin = cur.loadedPlugin;
    const preset = plugin.presets.find((p) => p.id === presetId);
    if (!preset) return;
    const params = resolvePluginParams(plugin.paramSchema, preset.params);
    liveFormulaGesture = null;
    paramCommandStack.push({
      modelId: plugin.meta.id,
      label: `预设 ${preset.name}`,
      beforeParams: cur.params,
      afterParams: params
    });
    set((s) => ({
      activePresetId: preset.id,
      paramContextEpoch: s.paramContextEpoch + 1,
      autoFreezeBadge: null,
      params,
      telemetry: { t: 0, observables: {}, events: [], invariants: [], formulaItems: [] },
      activeLayers: getDefaultLayers(plugin, preset.visibleLayers),
      isPlaying: false,
      oscilloscopeCollapsed: isNonTimeSeriesModel(plugin.meta.id, params),
      scrubTime: null,
      canUndo: paramCommandStack.canUndo(plugin.meta.id),
      canRedo: paramCommandStack.canRedo(plugin.meta.id),
      resetNonce: s.resetNonce + 1,
      lastParamEdit: { modelId: plugin.meta.id, resetNonce: s.resetNonce + 1, source: 'preset', changedKeys: [] },
      resetViewNonce: s.resetViewNonce + 1
    }));
  },

  applyExternalState: async (pluginId, presetId, overrideParams, experimentId) => {
    const canonical = resolveCanonicalModelId(pluginId);
    const seq = ++pluginSelectionSeq;
    if (get().isLessonTransitioning || get().lessonPresentation) set({ lessonPresentation: null, isLessonTransitioning: false, lessonError: null, activeDeckId: null, appMode: get().fullscreenPresentation ? 'stage' : 'studio', isPlaying: false });
    // A failed import is not a successful switch. Leave the current simulation,
    // measurements and edits in place; an obsolete request cannot own the alert.
    const fail=(kind:'unavailable'|'missing'|'stale')=>{
      if(seq!==pluginSelectionSeq)return;
      set({isLoadingPlugin:false,leftSidebarOpen:false,selectionFailure:{kind,
        retry:()=>{if(seq===pluginSelectionSeq)void get().applyExternalState(pluginId,presetId,overrideParams,experimentId);}
      }});
    };
    let plugin = pluginCache.get(canonical);
    if (!plugin) {
      set({isLoadingPlugin:true,selectionFailure:null});
      let loaded;
      try { loaded=await loadClassroom(canonical); }
      catch { fail('unavailable');return; }
      if(!loaded||loaded.meta.id!==canonical){fail('missing');return;}
      pluginCache.set(loaded.meta.id, loaded);
      plugin = loaded;
    }
    if (seq !== pluginSelectionSeq) return;
    // A custom saved scene can have its own asset id and explicit parameters.
    // An unresolved direct link must not substitute generic schema defaults.
    if(presetId!==undefined && !overrideParams && !plugin.presets.some(p=>p.id===presetId)){
      fail('stale'); return;
    }
    applyLoadedPluginState(set, plugin, presetId, overrideParams, experimentId);
  },

  updateParam: (key, value) => {
    get().updateParamsBatch({ [key]: value }, `调整 ${key}`);
  },

  updateParamsBatch: (patch, label = '画布参数调整') => {
    const cur = get();
    if (cur.isLessonTransitioning) return;
    const plugin = cur.loadedPlugin;
    // Unlike loading an incomplete preset, a malformed live drag must not
    // silently replace the previous measurement with its schema default.
    const edit = checkedControlEdits(patch, plugin.paramSchema);
    if (!edit) return;
    const merged = { ...cur.params, ...edit };
    const resolved = resolvePluginParams(plugin.paramSchema, merged);
    const changed = plugin.paramSchema.filter(field => resolved[field.key] !== cur.params[field.key]);
    if (!changed.length) return;
    if (!cur.lessonPresentation && liveFormulaGesture===null && isDirectObservationPatch(plugin.meta.id==='em-capacitor-millikan',cur.params,resolved)) {
      paramCommandStack.push({modelId:plugin.meta.id,label,beforeParams:cur.params,afterParams:resolved});
      set({activePresetId:null,params:resolved,scrubTime:null,
        canUndo:paramCommandStack.canUndo(plugin.meta.id),canRedo:paramCommandStack.canRedo(plugin.meta.id)});
      return;
    }
    const interruptedGesture = liveFormulaGesture !== null;
    if (liveFormulaGesture) get().endLiveFormula(liveFormulaGesture.modelId, liveFormulaGesture.key, liveFormulaGesture.epoch);
    const contextChanged = interruptedGesture || changed.some(field => field.kind !== 'number');
    if (!cur.lessonPresentation) paramCommandStack.push({
      modelId: plugin.meta.id,
      label,
      beforeParams: cur.params,
      afterParams: resolved
    });
    set((s) => ({
      activePresetId: null,
      params: resolved,
      ...w01ModeLayerTransition(plugin.meta.id, s.params.mode, resolved.mode, s.activeLayers),
      scrubTime: null,
      autoFreezeBadge: null,
      paramContextEpoch: s.paramContextEpoch + (contextChanged ? 1 : 0),
      ...((plugin.getParamFields||plugin.meta.id==='mech-kinematics-chase'||clockLockedFor(plugin,resolved))?{isPlaying:false}:{}),
      ...((plugin.meta.id==='exp-mechanics-error-lab'&&cur.params.scenario!==resolved.scenario)||Object.prototype.hasOwnProperty.call(patch, 'topology')||((plugin.meta.id==='thermo-piston-gas-laws'||plugin.meta.id==='thermo-cycles-kinetic-md'||plugin.meta.id==='modern-rutherford-bohr'||plugin.meta.id==='comp-relativity-quantum-tunneling')&&Object.prototype.hasOwnProperty.call(patch,'mode'))
        ? { oscilloscopeCollapsed: isNonTimeSeriesModel(plugin.meta.id, resolved) }
        : {}),
      canUndo: !cur.lessonPresentation && paramCommandStack.canUndo(plugin.meta.id),
      canRedo: !cur.lessonPresentation && paramCommandStack.canRedo(plugin.meta.id),
      resetNonce: s.resetNonce + 1,
      lastParamEdit: {
        modelId: plugin.meta.id,
        resetNonce: s.resetNonce + 1,
        source: 'edit',
        changedKeys: changed.map((field) => field.key),
      },
    }));
  },

  undoParam: () => {
    const cur = get();
    if (cur.lessonPresentation || cur.isLessonTransitioning) return;
    if (liveFormulaGesture) get().endLiveFormula(liveFormulaGesture.modelId, liveFormulaGesture.key, liveFormulaGesture.epoch);
    const entry = paramCommandStack.undo(cur.selectedPluginId);
    if (!entry) return;
    if (isDirectObservationPatch(cur.loadedPlugin.meta.id==='em-capacitor-millikan',cur.params,entry.beforeParams)) {
      set({activePresetId:null,params:entry.beforeParams,scrubTime:null,
        canUndo:paramCommandStack.canUndo(cur.selectedPluginId),canRedo:paramCommandStack.canRedo(cur.selectedPluginId)});
      return;
    }
    set((s) => ({
      activePresetId: null,
      params: entry.beforeParams,
      ...(clockLockedFor(s.loadedPlugin,entry.beforeParams)?{isPlaying:false}:{}),
      ...w01ModeLayerTransition(s.loadedPlugin.meta.id, s.params.mode, entry.beforeParams.mode, s.activeLayers),
      ...(s.loadedPlugin.meta.id==='exp-mechanics-error-lab'&&s.params.scenario!==entry.beforeParams.scenario?{isPlaying:false,oscilloscopeCollapsed:isNonTimeSeriesModel(s.loadedPlugin.meta.id,entry.beforeParams)}:{}),
      ...((s.loadedPlugin.meta.id==='thermo-piston-gas-laws'||s.loadedPlugin.meta.id==='thermo-cycles-kinetic-md'||s.loadedPlugin.meta.id==='modern-rutherford-bohr'||s.loadedPlugin.meta.id==='comp-relativity-quantum-tunneling')?{isPlaying:false,oscilloscopeCollapsed:isNonTimeSeriesModel(s.loadedPlugin.meta.id,entry.beforeParams)}:{}),
      scrubTime: null,
      autoFreezeBadge: null,
      paramContextEpoch: s.paramContextEpoch + 1,
      canUndo: paramCommandStack.canUndo(cur.selectedPluginId),
      canRedo: paramCommandStack.canRedo(cur.selectedPluginId),
      resetNonce: s.resetNonce + 1,
      lastParamEdit: {
        modelId: s.loadedPlugin.meta.id,
        resetNonce: s.resetNonce + 1,
        source: 'undo',
        changedKeys: computeChangedParamKeys(s.params, entry.beforeParams, s.loadedPlugin.paramSchema),
      },
    }));
  },

  redoParam: () => {
    const cur = get();
    if (cur.lessonPresentation || cur.isLessonTransitioning) return;
    if (liveFormulaGesture) get().endLiveFormula(liveFormulaGesture.modelId, liveFormulaGesture.key, liveFormulaGesture.epoch);
    const entry = paramCommandStack.redo(cur.selectedPluginId);
    if (!entry) return;
    if (isDirectObservationPatch(cur.loadedPlugin.meta.id==='em-capacitor-millikan',cur.params,entry.afterParams)) {
      set({activePresetId:null,params:entry.afterParams,scrubTime:null,
        canUndo:paramCommandStack.canUndo(cur.selectedPluginId),canRedo:paramCommandStack.canRedo(cur.selectedPluginId)});
      return;
    }
    set((s) => ({
      activePresetId: null,
      params: entry.afterParams,
      ...(clockLockedFor(s.loadedPlugin,entry.afterParams)?{isPlaying:false}:{}),
      ...w01ModeLayerTransition(s.loadedPlugin.meta.id, s.params.mode, entry.afterParams.mode, s.activeLayers),
      ...(s.loadedPlugin.meta.id==='exp-mechanics-error-lab'&&s.params.scenario!==entry.afterParams.scenario?{isPlaying:false,oscilloscopeCollapsed:isNonTimeSeriesModel(s.loadedPlugin.meta.id,entry.afterParams)}:{}),
      ...((s.loadedPlugin.meta.id==='thermo-piston-gas-laws'||s.loadedPlugin.meta.id==='thermo-cycles-kinetic-md'||s.loadedPlugin.meta.id==='modern-rutherford-bohr'||s.loadedPlugin.meta.id==='comp-relativity-quantum-tunneling')?{isPlaying:false,oscilloscopeCollapsed:isNonTimeSeriesModel(s.loadedPlugin.meta.id,entry.afterParams)}:{}),
      scrubTime: null,
      autoFreezeBadge: null,
      paramContextEpoch: s.paramContextEpoch + 1,
      canUndo: paramCommandStack.canUndo(cur.selectedPluginId),
      canRedo: paramCommandStack.canRedo(cur.selectedPluginId),
      resetNonce: s.resetNonce + 1,
      lastParamEdit: {
        modelId: s.loadedPlugin.meta.id,
        resetNonce: s.resetNonce + 1,
        source: 'redo',
        changedKeys: computeChangedParamKeys(s.params, entry.afterParams, s.loadedPlugin.paramSchema),
      },
    }));
  },

  toggleLayer: (layerId) =>
    set((s) => ({
      activeLayers: s.activeLayers.includes(layerId)
        ? s.activeLayers.filter((id) => id !== layerId)
        : [...s.activeLayers, layerId]
    })),

  setPlaying: (playing) => set((s) => ({ isPlaying: (s.isLessonTransitioning||clockLockedFor(s.loadedPlugin,s.params))?false:playing, scrubTime: playing ? null : s.scrubTime,
    autoFreezeBadge: playing ? null : s.autoFreezeBadge })),
  togglePlaying: () =>
    set((s) => ({
      isPlaying: (s.isLessonTransitioning||clockLockedFor(s.loadedPlugin,s.params))?false:!s.isPlaying,
      scrubTime: !s.isPlaying ? null : s.scrubTime,
      autoFreezeBadge: !s.isPlaying ? null : s.autoFreezeBadge
    })),
  setPlaybackSpeed: (speed) => set({ playbackSpeed: speed }),
  toggleStrobe: () => set((s) => ({ strobeEnabled: !s.strobeEnabled })),
  togglePoeMask: () => set((s) => ({ poeMasked: !s.poeMasked })),
  setTheme: (theme) => set({ theme }),
  toggleTheme: () => set((s) => ({ theme: s.theme === 'chalkboard' ? 'projector' : 'chalkboard' })),
  toggleBigScreenMode: () =>
    set((s) => {
      const next = !s.bigScreenMode;
      return {
        bigScreenMode: next,
        leftSidebarOpen: false,
        rightSidebarOpen: true
      };
    }),
  toggleFullscreenPresentation: () => get().setAppMode(get().appMode === 'studio' ? 'stage' : 'studio'),
  setAppMode: (requested, deckId) => {
    const cur = get();
    if (cur.isLessonTransitioning && requested !== 'studio') return;
    if (requested === 'studio' && (cur.lessonPresentation || cur.isLessonTransitioning)) {
      ++pluginSelectionSeq;
      const origin = cur.lessonPresentation?.origin;
      if (origin) {
        applyLoadedPluginState(update => set(state => ({
          ...update(state), ...origin, selectedPluginId: origin.loadedPlugin.meta.id,
          appMode: 'studio', fullscreenPresentation: false, isPlaying: false,
          activeDeckId: null, storyBeatIndex: -1, lessonPresentation: null, isLessonTransitioning: false, lessonError: null
        })), origin.loadedPlugin, origin.activePresetId ?? undefined, origin.params);
      } else set({ isLessonTransitioning: false, isLoadingPlugin: false, lessonError: null, appMode: 'studio', fullscreenPresentation: false });
      return;
    }
    const decks = requested === 'story' ? getStoryDecks(cur.loadedPlugin, cur.lessonPresentation?.deck) : [];
    const deck = decks.find((item) => item.id === deckId) ?? decks[0];
    const appMode = requested === 'story' && !deck ? 'stage' : requested;
    const activeDeckId = appMode === 'story' ? deck?.id ?? null : null;
    if (cur.appMode === appMode && cur.activeDeckId === activeDeckId) return;
    liveFormulaGesture = null;
    set({ appMode, fullscreenPresentation: appMode !== 'studio', activeDeckId,
      ...(appMode !== 'story' ? { lessonPresentation: null, lessonError: null } : {}),
      storyBeatIndex: -1, paramContextEpoch: cur.paramContextEpoch + 1, autoFreezeBadge: null, isBlackout: false });
  },
  toggleBlackout: () => set((s) => ({ isBlackout: s.appMode === 'studio' ? false : !s.isBlackout })),
  setStoryBeat: (storyBeatIndex) => {
    if (get().isLessonTransitioning) return;
    liveFormulaGesture = null;
    set((s) => ({ storyBeatIndex, paramContextEpoch: s.paramContextEpoch + 1, autoFreezeBadge: null }));
  },
  setAutoFreezeBadge: (autoFreezeBadge) => set({ autoFreezeBadge }),
  syncStoryParams: (modelId, params) => {
    if (get().isLessonTransitioning || get().selectedPluginId !== modelId || get().params === params) return;
    // Keep an existing named preset only if this normalized publication
    // leaves every parameter unchanged. Never infer or restore an ID from
    // lookalike custom parameters after Story made a real edit.
    const before = get().params;
    const keys = Object.keys(before);
    const unchanged = keys.length === Object.keys(params).length &&
      keys.every(key => Object.hasOwn(params, key) && params[key] === before[key]);
    // Already normalized by the imperative stage; no reset/undo entry per animation frame.
    set(s=>({ params, activePresetId: unchanged ? s.activePresetId : null, scrubTime: null,
      ...(modelId==='exp-mechanics-error-lab'&&s.params.scenario!==params.scenario?{isPlaying:false,oscilloscopeCollapsed:isNonTimeSeriesModel(modelId,params)}:{}) }));
  },
  setStoryLayers: (modelId, layerIds) => {
    const state = get();
    if (state.isLessonTransitioning || state.selectedPluginId !== modelId) return;
    const allowed = new Set(state.loadedPlugin.layers.map((layer) => layer.id));
    set({ activeLayers: [...new Set(layerIds.filter((id) => allowed.has(id)))] });
  },
  beginLiveFormula: (modelId, key, epoch) => {
    const cur = get();
    if (cur.isLessonTransitioning || cur.selectedPluginId !== modelId || cur.paramContextEpoch !== epoch) return;
    if (liveFormulaGesture) get().endLiveFormula(liveFormulaGesture.modelId, liveFormulaGesture.key, liveFormulaGesture.epoch);
    liveFormulaGesture = { modelId, key, epoch, before: cur.params };
  },
  updateLiveFormula: (modelId, key, value, epoch) => {
    const cur = get();
    if (cur.isLessonTransitioning || cur.selectedPluginId !== modelId || cur.paramContextEpoch !== epoch || !Number.isFinite(value)) return;
    const field = cur.loadedPlugin.paramSchema.find((item) => item.key === key);
    if (field?.kind !== 'number') return;
    if (liveFormulaGesture?.modelId !== modelId || liveFormulaGesture.key !== key || liveFormulaGesture.epoch !== epoch) {
      if (cur.params[key] !== value) get().updateParam(key, value);
      return;
    }
    const params = resolvePluginParams(cur.loadedPlugin.paramSchema, { ...cur.params, [key]: value });
    if (params[key] === cur.params[key]) return;
    // Same reset semantics as a normal workbench slider; gesture is coalesced to one undo entry.
    set((s) => ({
      params,
      activePresetId: null,
      scrubTime: null,
      autoFreezeBadge: null,
      resetNonce: s.resetNonce + 1,
      lastParamEdit: {
        modelId: cur.loadedPlugin.meta.id,
        resetNonce: s.resetNonce + 1,
        source: 'live-formula',
        changedKeys: [key],
      },
    }));
  },
  endLiveFormula: (modelId, key, epoch) => {
    const gesture = liveFormulaGesture;
    if (!gesture || gesture.modelId !== modelId || gesture.key !== key || gesture.epoch !== epoch) return;
    liveFormulaGesture = null;
    const cur = get();
    if (cur.lessonPresentation || cur.isLessonTransitioning || cur.selectedPluginId !== modelId || cur.paramContextEpoch !== epoch || cur.params[key] === gesture.before[key]) return;
    paramCommandStack.push({ modelId, label: `活公式调整 ${key}`, beforeParams: gesture.before, afterParams: cur.params });
    set({ canUndo: paramCommandStack.canUndo(modelId), canRedo: paramCommandStack.canRedo(modelId) });
  },
  setLeftSidebarOpen: (open) => set({ leftSidebarOpen: open }),
  setRightSidebarOpen: (open) => set({ rightSidebarOpen: open }),
  setOscilloscopeCollapsed: (collapsed) => set({ oscilloscopeCollapsed: collapsed }),
  toggleAnnotation: () =>
    set((s) => ({
      annotationOpen: !s.annotationOpen,
      isPlaying: !s.annotationOpen ? false : s.isPlaying
    })),
  setMeasureTool: (measureTool) => set({ measureTool }),
  toggleAutoFbd: () => set((s) => ({ autoFbdEnabled: !s.autoFbdEnabled })),
  toggleFbdComponents: () => set((s) => ({ fbdComponentsEnabled: !s.fbdComponentsEnabled })),
  setActiveFrameId: (activeFrameId) => set({ activeFrameId }),
  toggleView3d: () => get().setView3d(!get().view3dEnabled),
  setView3d: (enabled) => set({ view3dEnabled: enabled, ...(enabled ? { activeFrameId: 'ground', scrubTime: null } : {}) }),
  triggerResetView: () => set((s) => ({ resetViewNonce: s.resetViewNonce + 1 })),
  triggerReset: () => {
    liveFormulaGesture = null;
    set((s) => ({
      isPlaying: false,
      scrubTime: null,
      autoFreezeBadge: null,
      paramContextEpoch: s.paramContextEpoch + 1,
      resetNonce: s.resetNonce + 1,
      lastParamEdit: { modelId: s.loadedPlugin.meta.id, resetNonce: s.resetNonce + 1, source: 'reset', changedKeys: [] },
    }));
  },
  triggerStepOnce: () =>
    set((s) => ({
      isPlaying: false,
      scrubTime: null,
      stepOnceNonce: (s.isLessonTransitioning||clockLockedFor(s.loadedPlugin,s.params))?s.stepOnceNonce:s.stepOnceNonce + 1
    })),
  setScrubTime: (t) => set({ scrubTime: t }),
  setTelemetry: (telemetry) => set({ telemetry })
}));
