import type { ParamRecord, StoryDeck, Viewport } from '@physforge/sim-sdk';
import { b4AtwoodNarrowStoryLayout } from '../../../../simulations/mech-free-sandbox/classroomView.js';
import { fitAtomicCamera } from './atomicCamera.js';

const MODEL = 'builder-mechanics-lab';

/** Only the automatic, narrow preset-story camera. Authored keyframes and
 * wider/non-docked views continue to use their existing camera owner. */
export function fitB4AtwoodFallbackStoryCamera(
  model: string, params: ParamRecord, viewport: Viewport, deck: StoryDeck, formulaDocked: boolean
) {
  if (model !== MODEL || params.scenario !== 'atwood-constrained' || !formulaDocked ||
    deck.modelId !== MODEL || deck.id !== MODEL + ':presets' || deck.beats.some(beat => beat.camera) ||
    !deck.beats.some(beat => beat.id === 'atwood-udwadia-analytical' && beat.paramPatch?.scenario === 'atwood-constrained')) return null;
  const layout = b4AtwoodNarrowStoryLayout(viewport.width, viewport.height);
  return layout ? fitAtomicCamera({ ...viewport, scale: layout.scale }, layout.apparatus, layout.labels, layout.safe) : null;
}
