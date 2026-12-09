import type { LabelObstacle, Viewport } from '@physforge/sim-sdk';

export interface B5HandleCaption {
  x: number;
  y: number;
  width: number;
  height: number;
  idleFont: string;
  hoverFont: string;
  padding: number;
  radius: number;
  obstacle: LabelObstacle;
}

/** One shared reservation/paint rectangle for the B5 initial phase point.
 * It describes caption ink only; never use it as a hit radius or drag target.
 * Compact views keep their existing label layout; reference desktop keeps
 * its exact font sizes but uses collision-aware placement.
 */
export function layoutB5HandleCaption(
  ctx: CanvasRenderingContext2D,
  vp: Pick<Viewport,'width'|'height'>,
  point: {x:number;y:number},
  text: string,
  mark: number,
  obstacles: readonly LabelObstacle[],
  searchRings=1,
  minimumWidth=600
): B5HandleCaption | null {
  if(vp.width<minimumWidth||vp.height<300)return null;
  const rawScale=Math.min(vp.width/1024,vp.height/571);
  const scale=rawScale>1.15?rawScale:1;
  const idleFont='bold '+Math.round(11*scale)+'px sans-serif';
  const hoverFont='bold '+Math.round(12*scale)+'px sans-serif';
  const padding=6*scale,margin=6;
  ctx.save();ctx.textAlign='left';ctx.textBaseline='middle';
  ctx.font=idleFont;const idle=ctx.measureText(text);
  ctx.font=hoverFont;const hover=ctx.measureText(text);
  ctx.restore();
  const width=Math.ceil(Math.max(idle.width,hover.width,idle.actualBoundingBoxRight,hover.actualBoundingBoxRight)+2*padding);
  const height=Math.ceil(2*Math.max(idle.actualBoundingBoxAscent,idle.actualBoundingBoxDescent,hover.actualBoundingBoxAscent,hover.actualBoundingBoxDescent)+2*padding);
  const gap=9*mark+5*scale;
  const candidates:{x:number;y:number}[]=[];
  // Calibrated-paper and opt-in portrait S04 may search extra rings;
  // every other call keeps the previously accepted six placements exactly.
  for(let ring=0;ring<searchRings;ring++){
    const g=gap+ring*Math.max(12,16*scale);
    candidates.push(
      {x:point.x+g,y:point.y+g},
      {x:point.x-width-g,y:point.y+g},
      {x:point.x+g,y:point.y-height-g},
      {x:point.x-width-g,y:point.y-height-g},
      {x:point.x-width/2,y:point.y+g},
      {x:point.x-width/2,y:point.y-height-g}
    );
    if(ring>0)candidates.push({x:point.x+g,y:point.y-height/2},{x:point.x-width-g,y:point.y-height/2});
  }
  for(const a of candidates){
    const {x,y}=a;
    if(x<margin||x+width>vp.width-margin||y<margin||y+height>vp.height-margin)continue;
    if(obstacles.some(o=>x+width+2>o.x-o.width/2&&x-2<o.x+o.width/2&&y+height+2>o.y-o.height/2&&y-2<o.y+o.height/2))continue;
    return {x,y,width,height,idleFont,hoverFont,padding,radius:Math.max(6,4*scale),
      obstacle:{x:x+width/2,y:y+height/2,width:width+4,height:height+4}};
  }
  // No unsafe guessed displacement. The existing compact layout remains the
  // fallback; the browser acceptance must still exercise the intended sizes.
  return null;
}
