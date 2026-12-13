// MIT. Compiled only in the seven native T02 lessons. The drawing and
// inverse controls both use the resulting isotropic metres-to-screen map.
export function licensedThermalCamera(p:Record<string,unknown>,width:number,height:number) {
  const [x0,x1,y0,y1]=p.mode==='kinetic-md-box'
    ? [-2.52,2.52,-1.63,1.50] as const
    : p.mode==='cycle-carnot' && !(Number(p.tHotK)>Number(p.tColdK))
      ? [-2.30,2.30,-1.35,1.40] as const
      : [-2.76,2.52,-1.82,1.55] as const;
  // 12 + 114 px beside the diagram or 8 + 44 px above it. The button
  // still lives on its canvas. Maximise ink instead of assuming that
  // the panel or the actual trace has a fixed orientation or size.
  const edge=6,side=130,head=56;
  const along=Math.min((width-side-edge)/(x1-x0),(height-2*edge)/(y1-y0));
  const below=Math.min((width-2*edge)/(x1-x0),(height-head-edge)/(y1-y0));
  const ppm=Math.max(.01,along,below);
  const left=along>below ? side : edge, top=along>below ? edge : head;
  const cx=Math.max(left+(x1-x0)*ppm/2,
                    Math.min(width/2,width-edge-(x1-x0)*ppm/2));
  const cy=Math.max(top+(y1-y0)*ppm/2,
                    Math.min(height/2,height-edge-(y1-y0)*ppm/2));
  return {
    scale:ppm/Math.max(1,.24*Math.min(width,height)),
    offsetX:cx-.45*width-(x0+x1)*ppm/2,
    offsetY:cy-.50*height+(y0+y1)*ppm/2,
  };
}
