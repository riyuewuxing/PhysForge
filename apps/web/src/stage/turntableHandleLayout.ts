/** M07 paint and hit sizes use CSS pixels, never backing-store DPR. */
export function turntableHandleScale(width: number, height: number): number {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return 1;
  return Math.min(2, Math.max(1, Math.min(width / 1280, height / 720)));
}

export function turntableLengthCaption(
  x: number, y: number, width: number, height: number, textWidth: number, rodPixels: number, mark: number,
): {x: number; y: number} {
  const inset = 6 * mark;
  const right = Math.max(inset, width - textWidth - inset);
  const offset = Math.max(20 * mark, .065 * rodPixels + 12 * mark);
  return {
    x: Math.max(inset, Math.min(right, x + offset)),
    y: Math.max(14 * mark, Math.min(height - inset, y + 4 * mark)),
  };
}
