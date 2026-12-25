import { afterEach, describe, expect, it } from 'vitest';
import { resolvePluginParams } from '@physforge/sim-sdk';
import { loadSimulationById } from '@physforge/simulations/catalog';
import type { LessonDocumentV1 } from '@physforge/workspace-vault';
import { isNonTimeSeriesModel, useClassroomStore } from './useClassroomStore.js';

describe('external scene preset identity', () => {
  const get = useClassroomStore.getState;
  const initial = get();
  const modelId = 'modern-photoelectric-compton';
  const presetId = 'photoelectric-sodium-violet';

  afterEach(() => useClassroomStore.setState(initial));

  it('shows custom parameters when AI overrides the default preset without a preset ID', async () => {
    await get().applyExternalState(modelId, undefined, { wavelengthNm: 400 });
    expect(get().params.wavelengthNm).toBe(400);
    expect(get().activePresetId).toBeNull();
  });

  it('does not claim the explicitly named preset if its parameters differ', async () => {
    await get().applyExternalState(modelId, presetId, { wavelengthNm: 400 });
    expect(get().params.wavelengthNm).toBe(400);
    expect(get().activePresetId).toBeNull();
  });

  it('preserves genuine preset identity for exactly matching resolved parameters and restores it on selection', async () => {
    await get().applyExternalState(modelId, presetId);
    expect(get().activePresetId).toBe(presetId);
    expect(get().params.wavelengthNm).toBe(405);
    const authored = get().loadedPlugin.presets.find(p => p.id === presetId);
    if (!authored) throw new Error('Missing photoelectric preset');
    const exact = resolvePluginParams(get().loadedPlugin.paramSchema, authored.params);
    await get().applyExternalState(modelId, presetId, exact);
    expect(get().activePresetId).toBe(presetId);
    await get().applyExternalState(modelId, 'nonexistent-preset', exact);
    expect(get().activePresetId).toBeNull();
    get().applyPreset(presetId);
    expect(get().activePresetId).toBe(presetId);
    expect(get().params).toEqual(exact);
  });
});

describe('generated Story preset identity', () => {
  const get=useClassroomStore.getState;
  const initial=get();
  const model='wave-vibration-coupling', preset='transverse-slope-rule';
  afterEach(()=>useClassroomStore.setState(initial));

  it('keeps the selected authored ID through an exact publication and real stage/studio exit',async()=>{
    await get().applyExternalState(model,preset);
    const stock={...get().params};
    expect(get().activePresetId).toBe(preset);
    get().setAppMode('stage');
    get().setAppMode('story');
    get().syncStoryParams(model,{...stock});
    expect(get().activePresetId).toBe(preset);
    get().setAppMode('stage');
    get().setAppMode('studio');
    expect(get().activePresetId).toBe(preset);
    expect(get().params).toEqual(stock);
  });

  it('does not claim a named preset after a real change or coincidental custom return',async()=>{
    await get().applyExternalState(model,preset);
    const stock={...get().params};
    get().setAppMode('story');
    get().syncStoryParams(model,{...stock,probeX:1.25});
    expect(get().activePresetId).toBeNull();
    expect(get().params.probeX).toBe(1.25);
    get().syncStoryParams(model,{...stock});
    expect(get().activePresetId).toBeNull();
  });
});

describe('lesson presentation isolates scene and workbench contexts', () => {
  const get = useClassroomStore.getState;
  const initial = get();
  afterEach(() => { get().setAppMode('studio'); useClassroomStore.setState(initial); });
  async function sample(): Promise<LessonDocumentV1> {
    const first = initial.loadedPlugin;
    const second = await loadSimulationById('mech-block-conveyor');
    if (!second) throw new Error('missing model');
    return { schemaVersion: '1.0', id: 'test-lesson', title: '课堂', revision: 1, objectives: [],
      segments: [
        { id: 'first', label: '第一段', scene: { schemaVersion: '2.0', modelId: first.meta.id, params: { ...initial.params }, visibleLayers: [], activeFrameId: 'ground' } },
        { id: 'second', label: '第二段', scene: { schemaVersion: '2.0', modelId: second.meta.id, params: resolvePluginParams(second.paramSchema, second.presets[0]?.params), visibleLayers: second.layers.filter(l=>l.defaultVisible).map(l=>l.id), activeFrameId: 'ground' } }
      ] };
  }
  it('switches complete snapshots and restores workbench on exit', async () => {
    const doc = await sample();
    await get().applyExternalState('modern-photoelectric-compton', undefined, { wavelengthNm: 400 });
    const origin = { model: get().selectedPluginId, params: { ...get().params }, layers: [...get().activeLayers] };
    expect(await get().startLesson(doc)).toBe(true);
    const firstDeck = get().activeDeckId;
    expect(get().params).toEqual(doc.segments[0]!.scene.params);
    expect(get().activeLayers).toEqual([]);
    expect(get().isPlaying).toBe(false);
    expect(await get().navigateLesson(1)).toBe(true);
    expect(get().activeDeckId).not.toBe(firstDeck);
    expect(get().selectedPluginId).toBe('mech-block-conveyor');
    expect(get().params).toEqual(doc.segments[1]!.scene.params);
    get().syncStoryParams(doc.segments[0]!.scene.modelId, doc.segments[0]!.scene.params);
    expect(get().params).toEqual(doc.segments[1]!.scene.params);
    expect(get().telemetry.t).toBe(0);
    expect(await get().navigateLesson(1)).toBe(false);
    get().setAppMode('studio');
    expect(get().lessonPresentation).toBeNull();
    expect(get().selectedPluginId).toBe(origin.model);
    expect(get().params).toEqual(origin.params);
    expect(get().activeLayers).toEqual(origin.layers);
    expect(get().isPlaying).toBe(false);
  });
  it('keeps blackout across forward and backward lesson activation, clearing it on exit', async () => {
    const doc = await sample();
    expect(await get().startLesson(doc)).toBe(true);
    expect(get().isBlackout).toBe(false);
    get().toggleBlackout();
    expect(await get().navigateLesson(1)).toBe(true);
    expect(get().isBlackout).toBe(true);
    expect(await get().navigateLesson(-1)).toBe(true);
    expect(get().isBlackout).toBe(true);
    get().setAppMode('studio');
    expect(get().isBlackout).toBe(false);
  });
  it('does not advance a preview and rejects a superseded launch', async () => {
    const doc = await sample();
    expect(await get().startLesson(doc, 'second')).toBe(true);
    expect(get().lessonPresentation?.preview).toBe(true);
    expect(await get().navigateLesson(-1)).toBe(false);
    get().setAppMode('studio');
    const pending = get().startLesson(doc);
    get().setAppMode('studio');
    expect(await pending).toBe(false);
    expect(get().appMode).toBe('studio');
    expect(get().isLessonTransitioning).toBe(false);
    expect(get().lessonPresentation).toBeNull();
  });
});


describe('X01 synthetic tape has no elapsed-time controls', () => {
  const get=useClassroomStore.getState;
  const initial=get();
  afterEach(()=>useClassroomStore.setState(initial));
  it('restores the scope through scene changes, undo and redo and blocks static playback', async()=>{
    await get().applyExternalState('exp-mechanics-error-lab',undefined,{scenario:'synthetic-tape'});
    expect(get().oscilloscopeCollapsed).toBe(true);
    const nonce=get().stepOnceNonce;
    get().setPlaying(true);get().togglePlaying();get().triggerStepOnce();
    expect(get().isPlaying).toBe(false);expect(get().stepOnceNonce).toBe(nonce);
    get().applyPreset('af-under-compensated-f-intercept');
    expect(get().oscilloscopeCollapsed).toBe(false);
    get().setPlaying(true);expect(get().isPlaying).toBe(true);
    get().updateParam('scenario','synthetic-tape');
    expect(get().isPlaying).toBe(false);expect(get().oscilloscopeCollapsed).toBe(true);
    get().undoParam();expect(get().oscilloscopeCollapsed).toBe(false);
    get().redoParam();expect(get().oscilloscopeCollapsed).toBe(true);
    get().updateParam('scenario','under-compensated');
    expect(get().oscilloscopeCollapsed).toBe(false);
    get().setOscilloscopeCollapsed(true);
    get().updateParam('rulerOffsetCm',2);
    get().undoParam();expect(get().oscilloscopeCollapsed).toBe(true);
  });
});

describe('W01 native mode core-layer transition', () => {
  const get=useClassroomStore.getState;
  const initial=get();
  afterEach(()=>useClassroomStore.setState(initial));
  it('adds only the newly entered family core, preserving all other layer choices and paused state', async()=>{
    await get().applyExternalState('wave-vibration-coupling','transverse-slope-rule');
    const layers=get().activeLayers.slice();
    expect(layers).not.toContain('interferenceField');
    expect(layers).not.toContain('dopplerFronts');
    const before=get().params;
    get().updateParam('mode','interference');
    expect(get().activeLayers).toEqual([...layers,'interferenceField']);
    expect(get().activePresetId).toBeNull();
    expect(get().isPlaying).toBe(false);
    expect(get().params).toEqual({...before,mode:'interference'});
    get().updateParam('mode','doppler');
    expect(get().activeLayers).toEqual([...layers,'interferenceField','dopplerFronts']);
  });
  it('tracks lastParamEdit provenance with matching modelId and resetNonce', async () => {
    await get().applyExternalState('junior-ohms-law', 'manual-blank-10ohm');
    expect(get().lastParamEdit?.source).toBe('load');
    expect(get().lastParamEdit?.modelId).toBe('junior-ohms-law');
    expect(get().lastParamEdit?.resetNonce).toBe(get().resetNonce);

    get().updateParam('voltageV', 3.5);
    expect(get().lastParamEdit?.source).toBe('edit');
    expect(get().lastParamEdit?.changedKeys).toEqual(['voltageV']);
    expect(get().lastParamEdit?.resetNonce).toBe(get().resetNonce);

    get().undoParam();
    expect(get().lastParamEdit?.source).toBe('undo');
    expect(get().lastParamEdit?.changedKeys).toEqual(['voltageV']);
    expect(get().lastParamEdit?.resetNonce).toBe(get().resetNonce);

    get().redoParam();
    expect(get().lastParamEdit?.source).toBe('redo');
    expect(get().lastParamEdit?.changedKeys).toEqual(['voltageV']);
    expect(get().lastParamEdit?.resetNonce).toBe(get().resetNonce);

    get().applyPreset('fixed-20ohm-compare');
    expect(get().lastParamEdit?.source).toBe('preset');
    expect(get().lastParamEdit?.resetNonce).toBe(get().resetNonce);

    get().triggerReset();
    expect(get().lastParamEdit?.source).toBe('reset');
    expect(get().lastParamEdit?.resetNonce).toBe(get().resetNonce);
  });
  it('does not re-enable a hidden layer on unrelated edits or within the same mode family',async()=>{
    await get().applyExternalState('wave-vibration-coupling','transverse-slope-rule');
    useClassroomStore.setState({activeLayers:['probeParticle']});
    get().updateParam('frequency',1.5);
    expect(get().activeLayers).toEqual(['probeParticle']);
    get().updateParam('mode','standing');
    expect(get().activeLayers).toEqual(['probeParticle']);
    get().updateParam('mode','interference');
    expect(get().activeLayers).toEqual(['probeParticle','interferenceField']);
    get().undoParam();
    expect(get().params.mode).toBe('standing');
    expect(get().activeLayers).toEqual(['probeParticle','interferenceField','waveform']);
    get().redoParam();
    expect(get().params.mode).toBe('interference');
    expect(get().activeLayers).toEqual(['probeParticle','interferenceField','waveform']);
  });
});

describe('builder-circuit-mna static vs transient scope policy', () => {
  const get = useClassroomStore.getState;
  const initial = get();
  afterEach(() => useClassroomStore.setState(initial));

  it('collapses oscilloscope by default for static series-parallel-branches while keeping RC presets dynamic', async () => {
    await get().applyExternalState('builder-circuit-mna', 'series-parallel-branches');
    expect(isNonTimeSeriesModel('builder-circuit-mna', get().params)).toBe(true);
    expect(get().oscilloscopeCollapsed).toBe(true);

    // Switching from RC transient back to series-parallel-branches MUST collapse again
    get().applyPreset('rc-charging-curve');
    expect(isNonTimeSeriesModel('builder-circuit-mna', get().params)).toBe(false);
    expect(get().oscilloscopeCollapsed).toBe(false);

    get().applyPreset('series-parallel-branches');
    expect(isNonTimeSeriesModel('builder-circuit-mna', get().params)).toBe(true);
    expect(get().oscilloscopeCollapsed).toBe(true);

    // Bridge capacitor polarity remains dynamic
    get().applyPreset('bridge-capacitor-polarity');
    expect(isNonTimeSeriesModel('builder-circuit-mna', get().params)).toBe(false);
    expect(get().oscilloscopeCollapsed).toBe(false);
  });
});
