const waveModel = 'wave-vibration-coupling';
const slopePreset = 'transverse-slope-rule';

interface W01SlopeContext {
  selectedPluginId: string;
  loadedPlugin: { meta: { id: string } };
  activePresetId: string | null;
  params: Readonly<Record<string, unknown>>;
  appMode: string;
  isLoadingPlugin: boolean;
  isLessonTransitioning: boolean;
  paramContextEpoch: number;
}

function isDirectWaveContext(s: W01SlopeContext): boolean {
  return s.selectedPluginId === waveModel && s.loadedPlugin.meta.id === waveModel &&
    s.params.mode === 'transverse' && s.appMode !== 'story' &&
    !s.isLoadingPlugin && !s.isLessonTransitioning;
}

/** Paint-only lineage; never changes the actual preset or parameters.
 * Consume every store transition, including contexts that never get painted.
 * Only an in-context probe edit may inherit the known authored layout. */
export function nextW01SlopeLineage(
  retained: boolean, previous: W01SlopeContext, current: W01SlopeContext
): boolean {
  if (!isDirectWaveContext(current)) return false;
  if (current.activePresetId !== null) return current.activePresetId === slopePreset;
  if (!retained || !isDirectWaveContext(previous) ||
    (previous.activePresetId !== null && previous.activePresetId !== slopePreset)) return false;
  // Chrome, viewport, telemetry, play/pause, and the studio/stage switch
  // can leave the parameters alone. The stage itself still gates painting.
  if (current.params === previous.params) return true;
  // Imports, restoration from another experiment, and history commands
  // advance the context epoch. Never infer lineage from similar numbers.
  if (current.paramContextEpoch !== previous.paramContextEpoch) return false;

  const keys = Object.keys(current.params), x = current.params.probeX;
  return typeof x === 'number' && Number.isFinite(x) && x !== previous.params.probeX &&
    keys.length === Object.keys(previous.params).length &&
    keys.every(key => Object.hasOwn(previous.params, key) &&
      (key === 'probeX' || current.params[key] === previous.params[key]));
}
