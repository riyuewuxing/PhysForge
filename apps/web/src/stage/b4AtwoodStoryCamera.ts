import type { ParamRecord, StoryDeck, Viewport } from '@physforge/sim-sdk';
import { b4AtwoodNarrowStoryLayout } from '../../../../simulations/mech-free-sandbox/classroomView.js';
import { fitAtomicCamera } from './atomicCamera.js';

const MODEL = 'builder-mechanics-lab';
const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));
const smooth = (lo: number, hi: number, x: number) => {
  const t = clamp((x - lo) / (hi - lo), 0, 1);
  return t * t * (3 - 2 * t);
};

/** Only the automatic narrow preset-story camera. Caption/formula remain
 * outside the Canvas. The width shoulders return to the untouched wide
 * legacy camera before its existing 900px sidebar-reserve breakpoint. */
export function fitB4AtwoodFallbackStoryCamera(
  model: string, params: ParamRecord, viewport: Viewport, deck: StoryDeck, formulaDocked: boolean
) {
  if (model !== MODEL || params.scenario !== 'atwood-constrained' || !formulaDocked ||
    deck.modelId !== MODEL || deck.id !== MODEL + ':presets' || deck.beats.some(beat => beat.camera) ||
    !deck.beats.some(beat => beat.id === 'atwood-udwadia-analytical' && beat.paramPatch?.scenario === 'atwood-constrained')) return null;
  const { width, height } = viewport;
  if (!Number.isFinite(width) || !Number.isFinite(height)) return null;
  const strength = smooth(600, 660, width) * (1 - smooth(742, 890, width)) * smooth(260, 330, height);
  if (strength === 0) return null;

  const layout = b4AtwoodNarrowStoryLayout(width, height);
  if (!layout) return null;
  const full = fitAtomicCamera({ ...viewport, scale: layout.scale }, layout.apparatus, layout.labels, layout.safe);
  if (!full || strength === 1) return full;

  // During a shoulder the legacy anchor can be used if its complete envelope
  // clears the real Canvas. Keep secondary edge padding in both projections,
  // and retain the larger reference pad on the full-strength fit itself.
  const clearance = { left: 16, right: width - 16, top: 24, bottom: height - 16 };
  const legacy = fitAtomicCamera(viewport, layout.apparatus, layout.labels, clearance);
  if (!legacy) return null;
  const b = legacy.contentBounds, q = legacy.camera;
  const dx = clamp(viewport.offsetX - q.offsetX, clearance.left - b.left, clearance.right - b.right);
  const dy = clamp(viewport.offsetY - q.offsetY, clearance.top - b.top, clearance.bottom - b.bottom);
  const blend = (from: number, to: number) => from + (to - from) * strength;
  // At fixed viewport size, every world point and fixed-pixel label corner is
  // affine in the scale and offsets. Blending the enclosing bounds is
  // conservative and keeps the full trajectory inside both actual rails.
  return {
    camera: { ...full.camera, scale: blend(q.scale, full.camera.scale),
      offsetX: blend(q.offsetX + dx, full.camera.offsetX), offsetY: blend(q.offsetY + dy, full.camera.offsetY) },
    contentBounds: { left: blend(b.left + dx, full.contentBounds.left), right: blend(b.right + dx, full.contentBounds.right),
      top: blend(b.top + dy, full.contentBounds.top), bottom: blend(b.bottom + dy, full.contentBounds.bottom) }
  };
}
