/** Screen-space bounds of decorative B1 field marks, not physical field limits. */
export type SymbolRect = { left: number; right: number; top: number; bottom: number };

export function backgroundSymbolVisible(bounds: SymbolRect, occlusions?: readonly SymbolRect[]): boolean {
  return !occlusions?.some(r =>
    bounds.left <= r.right && bounds.right >= r.left &&
    bounds.top <= r.bottom && bounds.bottom >= r.top
  );
}

export function magneticMarkBounds(x: number, y: number): SymbolRect {
  // 6 CSS px ring, half stroke and a small antialias margin.
  return {left:x-8,right:x+8,top:y-8,bottom:y+8};
}

export function electricMarkBounds(x: number, baseY: number, tipY: number): SymbolRect {
  // Vertical arrow, <=11 px head, stroke, and bold 14px E label at (x+6, tipY-6).
  // Conservative bounds apply to either field direction, including label overhang.
  return {left:x-8,right:x+24,top:Math.min(baseY-3,tipY-23),bottom:Math.max(baseY+3,tipY+3)};
}
