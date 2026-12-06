export interface FbdLabelRect {
  readonly left: number;
  readonly right: number;
  readonly top: number;
  readonly bottom: number;
}

/** Baseline anchor for the existing Auto-FBD label's 17px backing plate.
 * Keep legacy anchors unless a real model label overlaps. On collision,
 * search the nearest clear edge combination in the same screen-space lane.
 * If a manual view has no clear slot, keep the original anchor. */
export function avoidNativeFbdLabels(
  x: number, y: number, width: number,
  bounds: FbdLabelRect, obstacles: readonly FbdLabelRect[]
): { x: number; y: number } {
  const gap = 3;
  const clears = (ax: number, ay: number) => obstacles.every(o =>
    ax - 4 + width + gap <= o.left || ax - 4 >= o.right + gap ||
    ay + 5 + gap <= o.top || ay - 12 >= o.bottom + gap);
  if (clears(x, y)) return { x, y };
  const minX = bounds.left + 4, maxX = bounds.right + 4 - width;
  const minY = bounds.top + 12, maxY = bounds.bottom - 5;
  if (minX > maxX || minY > maxY) return { x, y };
  const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));
  const xs = [clamp(x, minX, maxX), minX, maxX];
  const ys = [clamp(y, minY, maxY), minY, maxY];
  for (const o of obstacles) {
    xs.push(clamp(o.left + 4 - width - gap, minX, maxX), clamp(o.right + 4 + gap, minX, maxX));
    ys.push(clamp(o.top - 5 - gap, minY, maxY), clamp(o.bottom + 12 + gap, minY, maxY));
  }
  let best = { x, y }, bestDistance = Infinity;
  for (const ay of ys) for (const ax of xs) {
    const distance = (ax - x) ** 2 + (ay - y) ** 2;
    if (distance < bestDistance && clears(ax, ay)) {
      best = { x: ax, y: ay };
      bestDistance = distance;
    }
  }
  return best;
}
