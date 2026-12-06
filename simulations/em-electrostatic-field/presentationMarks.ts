/** CSS-pixel teaching marks for the finite E01 constructions. Preserve compact
 * labels, increase with actual display space, independent of camera zoom/DPR. */
export function electroFiniteTeachingMark(width:number,height:number):number{
  return Math.max(1,Math.min(2.5,Math.min(width/1280,height/720)));
}
