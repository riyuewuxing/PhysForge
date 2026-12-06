// Narrow-screen half-life teaching layout. Only diagram coordinates change;
// the engine's event times, sample order and graph axis semantics are untouched.
type N03Viewport={width:number;height:number};
export const halfLifePortrait=(v?:N03Viewport)=>!!v&&v.width<=500&&v.height>=1.12*v.width;
export const halfLifeGraphOffset=(v?:N03Viewport)=>halfLifePortrait(v)?{x:-1.125,y:-.6}:{x:0,y:0};
export function halfLifeGridLayout(n:number,v?:N03Viewport){
  const portrait=halfLifePortrait(v);
  const cols=Math.ceil(Math.sqrt(n*(portrait?3:1))),cell=(portrait?2.15:1.6)/cols;
  return {cols,cell,x:portrait?-1.075:-1.8,y:portrait?1.52:.9};
}
export function halfLifeViewBounds(v?:N03Viewport){
  return halfLifePortrait(v)?{minX:-1.26,maxX:1.26,minY:-2.54,maxY:2.22}:{minX:-1.92,maxX:2.24,minY:-1.90,maxY:1.72};
}
export const HALF_LIFE_RAIL_Y=-1.70;
export function halfLifeRail(v?:N03Viewport){
  const q=halfLifeGraphOffset(v);return {left:.15+q.x,right:2.1+q.x,y:HALF_LIFE_RAIL_Y+q.y};
}
