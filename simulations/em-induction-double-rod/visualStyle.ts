import { classroomMarkScale, drawMetallicRail } from '@physforge/sim-sdk';

export function inductionVisualPalette(projector: boolean) {
  return projector ? {
    field: '#64748b', fieldAlpha: .86,
    load: '#92400e', loadLabel: '#78350f',
    current: '#92400e', currentLabel: '#78350f',
    force: '#9f1239', velocity: '#075985', external: '#166534',
    rod: '#0369a1', rodCore: '#bae6fd', rod2: '#86198f', rod2Core: '#f5d0fe',
    rod2Label: '#86198f', note: '#475569'
  } : {
    field: '#94a3b8', fieldAlpha: .58,
    load: '#fbbf24', loadLabel: '#fde047',
    current: '#fbbf24', currentLabel: '#fde047',
    force: '#ff766d', velocity: '#7deeff', external: '#4ade80',
    rod: '#38d6f5', rodCore: '#f0feff', rod2: '#f472b6', rod2Core: '#fce7f3',
    rod2Label: '#f9a8d4', note: '#a8b7c9'
  };
}

/** Share label typography between the renderer and the conservative camera fit. */
export function inductionLabelSizes(width:number,height:number) {
  const roomy=width>=900&&height>=480;
  const scale=classroomMarkScale(width,height);
  const px=(size:number)=>Math.round(size*scale);
  return {velocity:px(roomy?15:14),current:px(roomy?16:15),force:px(width>=1100||roomy?17:15)};
}

/** Scale field and load key labels for projection without enlarging compact controls. */
export function inductionFixedLabelSizes(width:number,height:number) {
  const scale=classroomMarkScale(width,height);
  return {field:Math.round(14*scale),load:Math.round(13*scale)};
}

/** Shared type scale for secondary scene labels and their conservative camera fit. */
export function inductionSecondaryLabelSize(width:number,height:number):number {
  return Math.max(13,Math.round(14*classroomMarkScale(width,height)));
}

/** Signed screen length; separate physical quantities have separate display scales. */
export function inductionArrowLength(value: number, pixelsPerUnit: number, cap: number, viewportWidth=Infinity): number {
  if (!Number.isFinite(value) || !(pixelsPerUnit > 0) || !(cap > 0)) return 0;
  const compactScale=Math.max(.5,Math.min(1,viewportWidth/600));
  return Math.sign(value) * Math.min(cap, Math.abs(value) * pixelsPerUnit) * compactScale;
}

/** Decorative wake, not a sampled position history. No wake at rest. */
export function inductionWakeExtent(velocity: number): number {
  if (!Number.isFinite(velocity) || Math.abs(velocity) <= .01) return 0;
  return -Math.sign(velocity) * Math.min(165, Math.abs(velocity) * 70);
}

/** Keep the actual connected metal fully visible. Only shade the free
 * overhangs outside the leftmost/rightmost electrical contacts. Never erase
 * the scene or use destination-in/destination-out compositing. */
export function drawInductionRail(
  ctx: CanvasRenderingContext2D, x1: number, y: number, x2: number,
  leftContact: number, rightContact: number, thickness: number, projector: boolean
): void {
  if (![x1,y,x2,leftContact,rightContact,thickness].every(Number.isFinite) || x2<=x1 || thickness<=0) return;
  // Soft reflected light is confined to the actual connected section;
  // the free overhang keeps its existing fade, without a rectangular halo.
  const lo=Math.max(x1,Math.min(x2,leftContact)),hi=Math.max(lo,Math.min(x2,rightContact));
  if(!projector&&hi-lo>1){
    ctx.save();ctx.lineCap='round';ctx.strokeStyle='rgba(220,240,255,.32)';
    ctx.shadowColor='rgba(196,228,255,.85)';ctx.shadowBlur=16;ctx.lineWidth=thickness*.92;
    ctx.beginPath();ctx.moveTo(lo,y);ctx.lineTo(hi,y);ctx.stroke();ctx.restore();
  }
  drawMetallicRail(ctx,x1,y,x2,thickness);
  ctx.save();
  if(projector){
    ctx.strokeStyle='#64748b';ctx.lineWidth=1;
    ctx.strokeRect(x1+.5,y-thickness/2+.5,x2-x1-1,thickness-1);
  } else {
    // E04: a soft cylinder highlight, not an independent conductor.
    // The span and two fade ends are the actual moving electrical contacts.
    if(hi>lo+thickness){
      const specular=ctx.createLinearGradient(lo,0,hi,0);
      specular.addColorStop(0,'rgba(236,244,255,0)');
      specular.addColorStop(.16,'rgba(226,238,255,.68)');
      specular.addColorStop(.62,'rgba(255,255,255,.94)');
      specular.addColorStop(1,'rgba(213,233,253,0)');
      ctx.fillStyle=specular;
      ctx.fillRect(lo,y-thickness*.35,hi-lo,thickness*.15);
      ctx.fillStyle='rgba(255,255,255,.16)';
      ctx.fillRect(lo,y-thickness*.46,hi-lo,thickness*.07);
      ctx.fillStyle='rgba(15,23,42,.48)';
      ctx.fillRect(lo,y+thickness*.24,hi-lo,thickness*.16);
    }
    const fade=(edge:number,inner:number)=>{
      if(Math.abs(edge-inner)<.5)return;
      const g=ctx.createLinearGradient(edge,0,inner,0);
      g.addColorStop(0,'rgba(12,17,23,.84)');g.addColorStop(.4,'rgba(12,17,23,.34)');
      g.addColorStop(1,'rgba(12,17,23,0)');
      ctx.fillStyle=g;ctx.fillRect(Math.min(edge,inner),y-thickness/2,Math.abs(edge-inner),thickness);
    };
    fade(x1,lo);fade(x2,hi);
  }
  ctx.restore();
}

/** A larger, soft direction-dependent wake and metallic core; the rod
 * endpoints remain exactly at the shared diagram geometry coordinates. */
export function drawInductionRod(
  ctx: CanvasRenderingContext2D,x:number,yTop:number,yBot:number,v:number,
  tint:string,core:string,width:number,projector:boolean
):void{
  if(![x,yTop,yBot,v,width].every(Number.isFinite)||yBot<=yTop||width<=0)return;
  const extent=inductionWakeExtent(v);
  const h=yBot-yTop;
  if(Math.abs(extent)>.5&&h>10){
    ctx.save();
    const edge=x+extent;
    if(projector){
      const g=ctx.createLinearGradient(x,0,edge,0);
      g.addColorStop(0,tint+'26');g.addColorStop(.46,tint+'0e');g.addColorStop(1,tint+'00');
      ctx.fillStyle=g;ctx.fillRect(Math.min(edge,x),yTop+4,Math.abs(extent),h-8);
    }
    // Elliptical, feathered wake instead of a glowing rectangle. Negative
    // extent mirrors it behind rightward motion; endpoints and vector signs
    // are still supplied by the same physical model.
    ctx.translate(x,(yTop+yBot)/2);
    ctx.scale(extent,h*.52);
    const soft=ctx.createRadialGradient(0,0,0,0,0,1);
    soft.addColorStop(0,tint+(projector?'14':'96'));
    soft.addColorStop(.42,tint+(projector?'0c':'42'));
    soft.addColorStop(.76,tint+(projector?'03':'10'));
    soft.addColorStop(1,tint+'00');
    ctx.fillStyle=soft;ctx.fillRect(0,-1,1,2);
    ctx.restore();
  }
  // E04-specific cylindrical conductor finish. The contact coordinates and
  // 12 CSS-pixel decorative end caps are unchanged. Paper has no neon glow.
  const left=x-width/2,top=yTop-12,height=h+24,radius=width*.45;
  ctx.save();
  if(!projector){
    // A transverse halo, clipped by its own radial falloff, not a second rod.
    // Build in local normalized space so the ends remain softly feathered.
    ctx.save();ctx.translate(x,(yTop+yBot)/2);ctx.scale(width*2.75,(h+24)*.55);
    const soft=ctx.createRadialGradient(0,0,0,0,0,1);
    soft.addColorStop(0,tint+'5c');soft.addColorStop(.45,tint+'26');soft.addColorStop(1,tint+'00');
    ctx.fillStyle=soft;ctx.fillRect(-1,-1,2,2);ctx.restore();
  }
  const metal=ctx.createLinearGradient(left,0,left+width,0);
  metal.addColorStop(0,projector?tint:tint+'cc');
  metal.addColorStop(.23,core);metal.addColorStop(.52,tint);
  metal.addColorStop(.70,tint);metal.addColorStop(.92,projector?tint:core+'aa');metal.addColorStop(1,tint);
  ctx.fillStyle=metal;ctx.shadowColor=tint;ctx.shadowBlur=projector?0:15;
  ctx.beginPath();ctx.roundRect(left,top,width,height,radius);ctx.fill();ctx.shadowBlur=0;
  ctx.fillStyle=projector?'rgba(255,255,255,.48)':'rgba(242,253,255,.68)';
  ctx.beginPath();ctx.roundRect(left+width*.17,top+3,Math.max(.8,width*.10),height-6,width*.05);ctx.fill();
  if(projector){ctx.strokeStyle=tint;ctx.lineWidth=1;ctx.beginPath();ctx.roundRect(left+.5,top+.5,width-1,height-1,radius);ctx.stroke();}
  ctx.restore();
}

/** Display magnitude and the sign convention shared by the actual field markers. */
export function inductionFieldLabel(B: number): string {
  return B === 0 ? 'B = 0 T' : `B = ${Number(Math.abs(B).toPrecision(3))} T · ${B > 0 ? '垂直纸面向里' : '垂直纸面向外'}`;
}
