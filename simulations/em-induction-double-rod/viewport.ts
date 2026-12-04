import {createWorldMapper,type Viewport} from '@physforge/sim-sdk';
import {inductionDiagramGeometry,inductionFieldPoints,inductionLoadDimensions} from './diagramGeometry.js';
import {createInitialState,getEffectiveL2,type InductionParams,type InductionState} from './engine.js';
import {inductionArrowLength,inductionFieldLabel,inductionLabelSizes,inductionFixedLabelSizes,inductionSecondaryLabelSize} from './visualStyle.js';

/** Exact driven ideal-capacitor regime, including its authored default. */
export function isDrivenIdealSingleCapacitor(p:InductionParams):boolean {
  return p.rodMode==='single' && p.circuitLoad==='capacitor' &&
    p.resistorR===0 && p.rodResistance1===0 && p.externalForce>0 && p.frictionMu===0;
}
export type InductionSafeRect={left:number;right:number;top:number;bottom:number};

/** Keep the numeric force readout away from the actual magnetic glyph rows.
 * Normally place it in the gap just above the y=0 row. When zoom or a
 * short rail makes that gap too shallow, use the space above the upper row. */
export function inductionForceReadoutLayout(p:InductionParams,v:Viewport,fieldPoints=inductionFieldPoints(p)){
  const fontSize=inductionSecondaryLabelSize(v.width,v.height),hoverHeight=fontSize+10,clearance=8;
  const upperY=fieldPoints.reduce((top,point)=>Math.max(top,point.y),0);
  const rowRise=createWorldMapper(v).len(upperY),bandHeight=hoverHeight+2*clearance;
  const doubleDrivenEqual=p.rodMode==='double'&&p.circuitLoad==='resistor'&&p.externalForce>0&&
    Math.abs(getEffectiveL2(p)-p.railWidth)<1e-9;
  const ordinaryRise=clearance+(rowRise<bandHeight?rowRise:0);
  // Clear the conductor itself (not just the field crosses) in the
  // deliberately pulled equal-width classroom diagram.
  const railRise=doubleDrivenEqual?createWorldMapper(v).len(p.railWidth/2)+12:0;
  const bottomRise=Math.max(ordinaryRise,railRise);
  // Use a monotone envelope for the shrink-only fit's binary search.
  const topReserve=Math.max(hoverHeight+clearance+Math.min(rowRise,bandHeight),hoverHeight+railRise);
  return {fontSize,hoverHeight,bottomRise,topReserve};
}

/** Both capacitor presets retain the same topology when a parameter edit clears
 * the active preset ID. The painter and camera fit share these anchors. */
export function inductionCapacitorWindowLabels(
  s: Pick<InductionState,'x1'>,
  p: Pick<InductionParams,'rodMode'|'circuitLoad'|'railWidth'>,
  v: Viewport
) {
  if(p.rodMode!=='single'||p.circuitLoad!=='capacitor')return null;
  const m=createWorldMapper(v),x=m.toX(0);
  const fontPx=inductionSecondaryLabelSize(v.width,v.height),lineGap=fontPx+12;
  // Flank the existing B label instead of stacking two notes at the top.
  // The lower line clears both the rail and the painted rod's taller end cap.
  const fieldY=m.toY(p.railWidth/2)-Math.max(44,lineGap+fontPx/2+20);
  // x1 is the along-rail position in the ground frame, not rodDisplayX.
  const position=Number.isFinite(s.x1)?`${s.x1.toFixed(2)} m`:'—';
  return {fieldY,labels:[
    {id:'capacitor-schematic-window',x,y:fieldY-lineGap,text:'移动示意窗 · 图上定点不等于停杆',fontPx},
    {id:'capacitor-ground-position',x,y:fieldY+lineGap,text:`地面系沿轨 x₁ = ${position}`,fontPx}
  ]};
}

/** Conservative screen extent of the actual connected circuit and its annotations.
 * Fixed-pixel annotation margins do not scale physical geometry. The decorative
 * fading wake is intentionally not a mandatory fit constraint. */
export function inductionAnnotationWidth(width:number,safe?:InductionSafeRect):number{
  return safe&&safe.right>safe.left?Math.min(width,safe.right-safe.left):width;
}

export function inductionScreenBounds(s:InductionState,p:InductionParams,v:Viewport,safe?:InductionSafeRect):InductionSafeRect{
  const m=createWorldMapper(v),g=inductionDiagramGeometry(s,p),h=Math.max(g.l1,g.l2)/2;
  const r:InductionSafeRect={left:Infinity,right:-Infinity,top:Infinity,bottom:-Infinity};
  const include=(x:number,y:number,left:number,right:number,top:number,bottom:number)=>{
    r.left=Math.min(r.left,x-left);r.right=Math.max(r.right,x+right);
    r.top=Math.min(r.top,y-top);r.bottom=Math.max(r.bottom,y+bottom);
  };
  const textWidth=(t:string,size:number)=>[...t].reduce((w,ch)=>w+(ch.charCodeAt(0)>255?size:.75*size),12);
  const label=(x:number,y:number,t:string,size=14)=>{
    const w=textWidth(t,size)/2;include(x,y,w,w,size/2+8,size/2+8);
  };
  for(const seg of g.rails)for(const q of [seg.start,seg.end])include(m.toX(q.x),m.toY(q.y),12,12,12,12);
  const rod=(x:number,l:number)=>{include(m.toX(x),m.toY(l/2),18,18,25,12);include(m.toX(x),m.toY(-l/2),18,18,12,25);};
  const x1=m.toX(g.x1),x2=m.toX(g.x2),cy=m.toY(0);
  const fixedLabelSizes=inductionFixedLabelSizes(v.width,v.height);
  const secondaryLabelSize=inductionSecondaryLabelSize(v.width,v.height);
  const labelSizes=inductionLabelSizes(v.width,v.height),annotationWidth=inductionAnnotationWidth(v.width,safe);
  rod(g.x1,g.l1);
  if(g.double){
    rod(g.x2,g.l2);label(x2,m.toY(-g.l2/2)+31,`杆2 v₂=${s.v2.toFixed(2)} m/s`,secondaryLabelSize);
  }else{
    const half=m.len(inductionLoadDimensions(g.l1).halfPlateWidth);
    include(x2,cy,half+12,half+12,12,12);
    label(x2,m.toY(-g.l1/2)+28,p.circuitLoad==='battery'?'电源 E':p.circuitLoad==='capacitor'?'电容 C':'电阻 R',fixedLabelSizes.load);
  }
  const fieldPoints=inductionFieldPoints(p);
  for(const q of fieldPoints)include(m.toX(q.x),m.toY(q.y),6,6,6,6);
  const capacitorWindow=inductionCapacitorWindowLabels(s,p,v);
  label(m.toX(0),capacitorWindow?.fieldY??m.toY(h)-(g.schematicStep?76:44),inductionFieldLabel(p.magneticB),fixedLabelSizes.field);
  for(const note of capacitorWindow?.labels??[])label(note.x,note.y,note.text,note.fontPx);
  if(g.schematicStep)label(m.toX(0),m.toY(h)-26,'不同杆长 · 连接线为示意',secondaryLabelSize);
  const speed=inductionArrowLength(s.v1,60,135,annotationWidth);
  if(Math.abs(speed)>=6){
    const t=`${g.double?'v₁':'v'} = ${Math.abs(s.v1).toFixed(2)} m/s`,w=textWidth(t,labelSizes.velocity);
    include(x1+speed,cy+18,15,15,15,15);
    label(annotationWidth<600?x1+speed/2:x1+speed+Math.sign(speed)*(w/2+12),cy+(annotationWidth<600?44:18),t,labelSizes.velocity);
  }
  if(Math.abs(s.current)>.02)label((x1+x2)/2,m.toY(-h)+24,`I = ${Math.abs(s.current).toFixed(2)} A`,labelSizes.current);
  const amp=p.magneticB*p.railWidth*s.current;
  const force=!g.double&&p.circuitLoad==='battery'?amp:-amp;
  if(Math.abs(force)>.05){
    const length=inductionArrowLength(force,35,145,annotationWidth),size=labelSizes.force;
    const t=`F安 = ${Math.abs(amp).toFixed(2)} N`,w=textWidth(t,size);
    const forceY=cy-(g.double?10:18);
    include(x1+length,forceY,15,15,15,15);
    label(annotationWidth<600?x1+length/2:x1+Math.sign(length)*(w/2+14),forceY+(g.double?18:-24),t,size);
  }
  if(g.double){
    const f2=p.magneticB*getEffectiveL2(p)*s.current;
    if(Math.abs(f2)>.05){
      const length=inductionArrowLength(f2,35,145,annotationWidth);include(x2+length,cy-38,15,15,15,15);
      label(x2+length/2,cy-58,`F安₂ = ${Math.abs(f2).toFixed(2)} N`,secondaryLabelSize);
    }
  }
  if(Math.abs(p.externalForce)>.05){
    const length=inductionArrowLength(p.externalForce,24,120,annotationWidth);
    include(x1+length,cy+37,15,15,15,15);label(x1+length*.55,cy+57,'F外',secondaryLabelSize);
    if(p.externalForce>0){
      const handleX=m.toX(g.x1+Math.max(.25,p.externalForce*.1));
      const handleText=`F外=${p.externalForce.toFixed(1)}N`;
      // The hover card extends farther right and up than the idle ink.
      const readout=inductionForceReadoutLayout(p,v,fieldPoints);
      include(handleX,cy,15,28+textWidth(handleText,readout.fontSize),readout.topReserve,15);
    }
  }
  return r;
}

/** A single-file canvas is already separate from its parameter pane. Do not
 * apply the workbench's additional 320px inspector reservation to it.
 * Start centered on the actual circuit, then use the same conservative
 * bounds and isotropic shrink-only fit as the running simulation. */
export function resolveInductionSliceCamera(p:InductionParams,width:number,height:number){
  const w=Math.max(1,width),h=Math.max(1,height),s=createInitialState(p);
  const v:Viewport={width:w,height:h,dpr:1,scale:1.5,offsetX:w*.05,offsetY:0};
  const safe={left:26,right:w-26,top:28,bottom:h-28};
  const b=inductionScreenBounds(s,p,v,safe);
  const centered={...v,offsetX:v.offsetX+(w-b.left-b.right)/2,offsetY:v.offsetY+(h-b.top-b.bottom)/2};
  const fitted=fitInductionViewport(s,p,centered,safe);
  const next=fitted??centered;
  return {scale:next.scale,offsetX:next.offsetX,offsetY:next.offsetY};
}

const inside=(b:InductionSafeRect,s:InductionSafeRect)=>[b.left,b.right,b.top,b.bottom,s.left,s.right,s.top,s.bottom].every(Number.isFinite)&&b.left>=s.left&&b.right<=s.right&&b.top>=s.top&&b.bottom<=s.bottom;
export function inductionBoundsFit(s:InductionState,p:InductionParams,v:Viewport,safe:InductionSafeRect):boolean{
  return inside(inductionScreenBounds(s,p,v,safe),safe);
}

/** Translate first; shrink only when the actual extent cannot fit. Never
 * change state, clamp rod positions or use independent x/y scales. The
 * 10 px inner reserve avoids repeated camera corrections for tiny motions. */
export function fitInductionViewport(s:InductionState,p:InductionParams,v:Viewport,safe:InductionSafeRect,edgeFollow=false):Viewport|null{
  if(![v.width,v.height,v.scale,safe.left,safe.right,safe.top,safe.bottom].every(Number.isFinite)||v.width<=0||v.height<=0||v.scale<=0)return null;
  if(inductionBoundsFit(s,p,v,safe))return v;
  const reserve=edgeFollow ? .15 : 10;
  const target={left:safe.left+reserve,right:safe.right-reserve,top:safe.top+reserve,bottom:safe.bottom-reserve};
  const width=target.right-target.left,height=target.bottom-target.top;
  if(width<=0||height<=0)return null;
  const bounds=(scale:number)=>inductionScreenBounds(s,p,{...v,scale},safe);
  const canFit=(b:InductionSafeRect)=>[b.left,b.right,b.top,b.bottom].every(Number.isFinite)&&b.right-b.left<=width&&b.bottom-b.top<=height;
  let lo=Math.min(1e-6,v.scale),hi=v.scale;
  if(!canFit(bounds(lo)))return null;
  if(canFit(bounds(hi)))lo=hi;
  else for(let i=0;i<32;i++){
    const mid=(lo+hi)/2;if(canFit(bounds(mid)))lo=mid;else hi=mid;
  }
  const b=bounds(lo);
  const minimalCorrection=(lo:number,hi:number)=>Math.min(hi,Math.max(lo,0));
  const dx=edgeFollow?minimalCorrection(target.left-b.left,target.right-b.right):(target.left+target.right-b.left-b.right)/2;
  const dy=edgeFollow?minimalCorrection(target.top-b.top,target.bottom-b.bottom):(target.top+target.bottom-b.top-b.bottom)/2;
  const next={...v,scale:lo,offsetX:v.offsetX+dx,offsetY:v.offsetY+dy};
  return inductionBoundsFit(s,p,next,safe)?next:null;
}
