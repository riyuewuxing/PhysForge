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

/** A fixed, deliberately conservative left lane for the normalized HUD.
 * Compare mode bounds both angles by the release amplitude (radians below
 * 90°). In the real bob frame the ghost offset is L(sin θ_lin − sin θ),
 * not merely a single pendulum radius. Leave world artwork its entire lane.
 */
export function fitPendulumFollowCard(input: {
  area: { left: number; right: number; top: number };
  height: number; bobX: number; ppm: number; length: number; angle: number; rodLabelLeft: number; handleLabelLeft: number;
  obstacles: readonly { x: number; y: number; width: number; height: number }[];
}) {
  const {area,height,bobX,ppm,length,angle,rodLabelLeft,handleLabelLeft,obstacles}=input;
  if (![area.left,area.right,area.top,height,bobX,ppm,length,angle,rodLabelLeft,handleLabelLeft].every(Number.isFinite) ||
      ppm <= 0 || length < .4 || length > 3 || Math.abs(angle) > Math.PI/2) return null;
  const card=pendulumCardWorld(length), w=card.width*ppm, h=card.height*ppm;
  const amplitude=length*ppm*Math.sin(Math.abs(angle)), pad=2;
  const worldLeft=bobX-Math.max(
    2*amplitude+Math.max(4,.08*ppm), // complete hollow comparator swing
    amplitude+.324*ppm, // moving pivot support
    amplitude+Math.max(0,rodLabelLeft), // measured native centred label
    Math.max(4,.06*ppm)+12, // physical bob and its halo
    Math.max(0,handleLabelLeft) // actual handle ink with hover-box allowance
  )-pad;
  const left=area.left, top=area.top, right=left+w, bottom=top+h;
  if (left < pad || top < pad || right+pad > Math.min(area.right,worldLeft) || bottom+pad > height-12) return null;
  if (obstacles.some(o => ![o.x,o.y,o.width,o.height].every(Number.isFinite) ||
      left-pad < o.x+o.width/2 && right+pad > o.x-o.width/2 && top-pad < o.y+o.height/2 && bottom+pad > o.y-o.height/2)) return null;
  return { left,top,right,bottom,worldLeft,clearance:worldLeft-(right+pad) };
}
