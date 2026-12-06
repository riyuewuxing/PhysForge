import { resolveLabelBoxes, type CanvasLabel, type LabelObstacle, type Viewport } from '@physforge/sim-sdk';

type Box={left:number;top:number;right:number;bottom:number};
type Glyph={x:number;y:number;ink:Box};
export type FlatContactChrome={title:Box;other:readonly Box[]};
/** Fullscreen CSS dimensions, not DPR-scaled backing pixels. A compact
 * teaching view keeps its previously measured 12px placement unchanged. */
export function wideFlatContactCaptionFont(width:number,height:number):number|undefined {
  if(width<1700||height<960||width<=height)return undefined;
  return Math.round(16+(Math.max(0,Math.min(2160,height)-1080))*8/1080);
}
export const flatContactCaptionIds={contact:'flat-contact-title',angle:'flat-contact-angle',pattern:'wedge-pattern'} as const;

type HeaderRoles={contact:Glyph;angle:Glyph;pattern:Glyph};
type Slot={width:number;height:number;apparatusTop:number;patternTop:number};
const clearance=4;
const epsilon=1e-6;
const finiteBox=(b:Box)=>[b.left,b.right,b.top,b.bottom].every(Number.isFinite)&&b.right>b.left&&b.bottom>b.top;
const horizontalGap=(a:Box,b:Box)=>Math.max(b.left-a.right,a.left-b.right);
const gap=(a:Box,b:Box)=>Math.max(horizontalGap(a,b),b.top-a.bottom,a.top-b.bottom);
const clears=(a:Box,b:Box)=>gap(a,b)+epsilon>=clearance;
const fitsAbove=(b:Box,y:number)=>b.bottom<=y-clearance+epsilon;
const translate=(g:Glyph,y:number):Glyph=>y===g.y?g:({...g,y,ink:{...g.ink,top:g.ink.top+y-g.y,bottom:g.ink.bottom+y-g.y}});

/**
 * Only the three header annotations can move; real apparatus, field and
 * profile keep the current renderer's positions. Use actual font ink, not
 * the padded generic label resolver boxes. Unfittable views stay legacy.
 */
export function fitFlatContactCaptions(roles:HeaderRoles,chrome:FlatContactChrome,slot:Slot,otherGlyphs:readonly Box[]){
  const {contact,angle,pattern}=roles;
  if(![slot.width,slot.height,slot.apparatusTop,slot.patternTop].every(x=>Number.isFinite(x)&&x>0)||
    ![chrome.title,...chrome.other,...otherGlyphs].every(finiteBox)||
    !Object.values(roles).every(g=>Number.isFinite(g.x)&&Number.isFinite(g.y)&&finiteBox(g.ink)))return null;

  if(clears(contact.ink,chrome.title)&&clears(pattern.ink,chrome.title))return null;
  const rowY=Math.max(contact.y,pattern.y,chrome.title.bottom+clearance+
    Math.max(contact.y-contact.ink.top,pattern.y-pattern.ink.top));
  const a=translate(contact,rowY), b=translate(pattern,rowY);
  let angleY=angle.y;
  for(const title of [a,b]){
    if(horizontalGap(title.ink,angle.ink)<clearance)
      angleY=Math.max(angleY,title.ink.bottom+clearance+angle.y-angle.ink.top);
  }
  const c=translate(angle,angleY);
  const inset={left:clearance,top:clearance,right:slot.width-clearance,bottom:slot.height-clearance};
  const inside=(g:Glyph)=>g.ink.left>=inset.left&&g.ink.right<=inset.right&&g.ink.top>=inset.top&&g.ink.bottom<=inset.bottom;
  if(![a,b,c].every(inside)||![a,c].every(x=>fitsAbove(x.ink,slot.apparatusTop))||!fitsAbove(b.ink,slot.patternTop)||
    !clears(a.ink,b.ink)||!clears(a.ink,c.ink)||!clears(b.ink,c.ink))return null;
  if([a,b,c].some(x=>[chrome.title,...chrome.other,...otherGlyphs].some(o=>!clears(x.ink,o))))return null;
  return {contact:a,pattern:b,angle:c};
}

/** Same scheduled glyphs, except a fitted named compact header row. */
export function drawFlatContactCaptions(ctx:CanvasRenderingContext2D,raw:readonly CanvasLabel[],viewport:Viewport,
  chrome:FlatContactChrome,apparatusTop:number,patternTop:number,obstacles:readonly LabelObstacle[],railCenterY?:number):boolean{
  const wanted=Object.values(flatContactCaptionIds);
  if(wanted.some(id=>raw.filter(x=>x.id===id).length!==1))return false;
  ctx.save();
  try{
    const boxes=resolveLabelBoxes(raw,(text,font)=>{
      ctx.font=font??'600 13px system-ui, sans-serif';
      return ctx.measureText(text).width;
    },viewport.width,viewport.height,obstacles);
    if(boxes.some(b=>b.bgColor))return false; // This renderer only supplies unboxed glyphs.
    ctx.textAlign='center';
    ctx.textBaseline='middle';
    const ink=boxes.map(b=>{
      ctx.font=b.font??'600 13px system-ui, sans-serif';
      const t=ctx.measureText(b.text);
      return {id:b.id,x:b.x,y:b.y,ink:{left:b.x-t.actualBoundingBoxLeft,right:b.x+t.actualBoundingBoxRight,
        top:b.y-t.actualBoundingBoxAscent,bottom:b.y+t.actualBoundingBoxDescent}};
    });
    const role=(id:string)=>ink.find(x=>x.id===id)!;
    const chosen=fitFlatContactCaptions({
      contact:role(flatContactCaptionIds.contact),angle:role(flatContactCaptionIds.angle),pattern:role(flatContactCaptionIds.pattern)
    },chrome,{width:viewport.width,height:viewport.height,apparatusTop,patternTop},
    ink.filter(g=>!wanted.some(id=>id===g.id)).map(g=>g.ink));
    if(!chosen)return false;
    const y=new Map<string,number>([[flatContactCaptionIds.contact,chosen.contact.y],[flatContactCaptionIds.angle,chosen.angle.y],
      [flatContactCaptionIds.pattern,chosen.pattern.y]]);
    // Fit the axis name after the common pass so the wavelength caption and
    // all five tick positions are left alone. Only opt in from flat contact.
    const axis=role('axis'),tickInk=ink.filter(g=>/^tick-[0-4]$/.test(g.id));
    if(axis&&railCenterY!==undefined&&Number.isFinite(railCenterY)&&tickInk.length===5){
      const upper=Math.max(...tickInk.map(g=>g.ink.bottom))+clearance;
      const lower=railCenterY-1-clearance;
      if(axis.ink.bottom>lower && lower-upper >= axis.ink.bottom-axis.ink.top){
        const middle=(upper+lower)/2;
        const moved=translate(axis,axis.y+middle-(axis.ink.top+axis.ink.bottom)/2);
        if(ink.filter(g=>g.id!=='axis').every(g=>clears(moved.ink,g.ink)))y.set('axis',moved.y);
      }
    }
    for(const b of boxes){
      ctx.font=b.font??'600 13px system-ui, sans-serif';ctx.fillStyle=b.color;
      ctx.fillText(b.text,b.x,y.get(b.id)??b.y);
    }
    return true;
  }finally{ctx.restore();}
}

/** Shift only the resolved axis-name glyph above the actual wavelength rail.
 * Resolved ticks, control and all other inks stay at their original anchors. */
export function fitFlatContactStoryAxis(axis:Glyph,ticks:readonly Box[],others:readonly Box[],rail:Box):Glyph|null {
  if(!finiteBox(axis.ink)||!finiteBox(rail)||!Number.isFinite(axis.y)||
    ticks.length!==5||![...ticks,...others].every(finiteBox)||clears(axis.ink,rail))return null;
  const upper=Math.max(...ticks.map(t=>t.bottom))+clearance, lower=rail.top-clearance;
  if(lower-upper<axis.ink.bottom-axis.ink.top)return null;
  const moved=translate(axis,axis.y+(upper+lower-axis.ink.top-axis.ink.bottom)/2);
  return others.every(o=>clears(moved.ink,o))?moved:null;
}

/** Observer of the normal label layout, not a second collision resolver. */
export function drawFlatContactStoryRail(ctx:CanvasRenderingContext2D,raw:readonly CanvasLabel[],viewport:Viewport,
    obstacles:readonly LabelObstacle[],railY:number,railLeft:number,railRight:number):boolean{
  ctx.save();
  try {
    const boxes=resolveLabelBoxes(raw,(text,font)=>{
      ctx.font=font??'600 13px system-ui, sans-serif';
      return ctx.measureText(text).width;
    },viewport.width,viewport.height,obstacles);
    if(boxes.some(b=>b.bgColor))return false;
    ctx.textAlign='center';ctx.textBaseline='middle';
    const glyphs=boxes.map(b=>{
      ctx.font=b.font??'600 13px system-ui, sans-serif';
      const t=ctx.measureText(b.text);
      return {id:b.id,x:b.x,y:b.y,ink:{left:b.x-t.actualBoundingBoxLeft,right:b.x+t.actualBoundingBoxRight,
        top:b.y-t.actualBoundingBoxAscent,bottom:b.y+t.actualBoundingBoxDescent}};
    });
    const axis=glyphs.find(g=>g.id==='axis');
    if(!axis)return false;
    // Six CSS pixels reserve the rendered rail's half stroke plus the
    // physical pointer cue's interior; the underlying rail never moves.
    const moved=fitFlatContactStoryAxis(axis,glyphs.filter(g=>/^tick-[0-4]$/.test(g.id)).map(g=>g.ink),
      glyphs.filter(g=>g.id!=='axis').map(g=>g.ink),{left:railLeft,top:railY-6,right:railRight,bottom:railY+6});
    if(!moved)return false;
    for(const b of boxes){
      ctx.font=b.font??'600 13px system-ui, sans-serif';ctx.fillStyle=b.color;
      ctx.fillText(b.text,b.x,b.id==='axis'?moved.y:b.y);
    }
    return true;
  }finally{ctx.restore();}
}
