// Shared authored diagram bounds, with no runtime engine dependency.
export const QUANTUM_BOUNDS={minX:-2.42,minY:-2.12,maxX:2.42,maxY:1.86};

// View-only translation; canonical SVG and physical graph coordinates never change.
type QuantumViewport={width:number;height:number};
export function quantumPortrait(v?:QuantumViewport){return !!v&&v.width<=500&&v.height>=1.25*v.width;}
export function quantumPanelOffset(mode:unknown,layer:'apparatus'|'characteristic',v?:QuantumViewport){
  if(!quantumPortrait(v))return {x:0,y:0};
  if(mode==='compton')return layer==='apparatus'?{x:.60,y:1.65}:{x:-1.64,y:-1.65};
  return layer==='apparatus'?{x:1.20,y:1.82}:{x:-1.21,y:-1.72};
}
export function quantumViewBounds(mode:unknown,v?:QuantumViewport){
  if(!quantumPortrait(v))return QUANTUM_BOUNDS;
  return mode==='compton'?{minX:-1.72,maxX:1.95,minY:-2.91,maxY:3.38}:{minX:-1.44,maxX:1.44,minY:-3.91,maxY:3.54};
}
export function quantumInitialCamera(mode:unknown,v:QuantumViewport){
  if(!quantumPortrait(v))return {scale:1,offsetRatioX:-.05,offsetRatioY:0};
  const b=quantumViewBounds(mode,v);
  const ppm=Math.max(.01,Math.min((v.width-48)/(b.maxX-b.minX),(v.height-48)/(b.maxY-b.minY)));
  return {scale:ppm/(.24*Math.min(v.width,v.height)),offsetRatioX:.05-(b.minX+b.maxX)*ppm/(2*v.width),offsetRatioY:(b.minY+b.maxY)*ppm/(2*v.height)};
}

/** Isolated file canvas excludes the control sidebar. Fit all actual world
 * marks instead of inheriting the Web workbench's left-biased default. */
export function resolveQuantumSliceCamera(mode:unknown,width:number,height:number){
  const b=quantumViewBounds(mode,{width,height});
  const ppm=Math.max(.01,Math.min((width-64)/(b.maxX-b.minX),(height-64)/(b.maxY-b.minY)));
  return {scale:ppm/(.24*Math.max(1,Math.min(width,height))),
    offsetX:.05*width-(b.minX+b.maxX)*ppm/2,offsetY:(b.minY+b.maxY)*ppm/2};
}
