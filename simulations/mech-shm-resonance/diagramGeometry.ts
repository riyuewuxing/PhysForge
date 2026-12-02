// Shared physical anchors of the pendulum and its separately normalized teaching card.
export const PENDULUM_CARD = { width: 238, height: 184 } as const;
export function pendulumCardWorld(length: number) {
  const width = Math.max(1.05, 1.05*length);
  return { x: -length-width-.28, y: .35*length, width,
    height: width*PENDULUM_CARD.height/PENDULUM_CARD.width };
}
export function pendulumTeachingBounds(length: number, mode: string) {
  const card = pendulumCardWorld(length);
  const forced = mode === 'forced-resonance';
  // The driven rod may rotate through the top; both free modes start from
  // rest at |theta| <= 90 degrees. Include bob radii and equilibrium guides.
  const minX = Math.min(-length-.14,-.37,mode==='damped-free' ? Infinity : card.x-.04);
  return { minX,maxX:Math.max(length+.14,.37),
    minY:Math.min(-length-.22,mode==='damped-free' ? Infinity : card.y-card.height-.04),
    maxY:forced ? length+.15 : Math.max(.22,mode==='damped-free' ? 0 : card.y+.04) };
}
