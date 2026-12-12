import {classroomMarkScale,createWorldMapper,type Viewport} from '@physforge/sim-sdk';
import {capacitorGeometry,computeCapacitorMetrics,createInitialState,type CapacitorMillikanParams,type CapacitorMillikanState} from './engine.js';
import {capacitorMillikanPresets} from './presets.js';
export interface CapSafeRect {left:number;right:number;top:number;bottom:number}
export interface CapBox extends CapSafeRect {id:string}
export interface CapLabel {id:string;x:number;y:number;text:string;role:'ink'|'muted'|'rose'|'gold'|'green';font:string}
type Measure=(text:string,font:string)=>number;
const distanceStudyPreset=capacitorMillikanPresets.find(x=>x.id==='open-switch-distance-invariant')!.params;
const closedVoltageStudyPreset=capacitorMillikanPresets.find(x=>x.id==='closed-switch-const-u')!.params;
const comparisonKeys=['switchMode','groundMode','sourceVoltageU0','refDistanceMm','refAreaRatioS','refDielectricEr',
  'areaRatioS','dielectricEr','probeFracP','oilDropEnabled'] as const;
export const isOpenDistanceStudy=(p:CapacitorMillikanParams)=>comparisonKeys.every(k=>p[k]===distanceStudyPreset[k]);
// The stock constant-voltage distance comparison also keeps all reference/geometry inputs except d fixed.
export const isClosedVoltageStudy=(p:CapacitorMillikanParams)=>comparisonKeys.every(k=>p[k]===closedVoltageStudyPreset[k]);
export const estimateCapLabel:Measure=(text,font)=>Array.from(text).reduce((w,c)=>w+(c.codePointAt(0)!>255?13:8),0)
  *((Number(font.match(/([0-9]+)px/)?.[1])||13)/13);
const allLayers=new Set(['plates','oilDrop','electrometer']);
/** Model-local compact owner reservation. Hosts already fit these bounds around
 * their live chrome, so no pose guesses or host-specific pixel offsets apply. */
export interface CapOwnerLane {x:number;y:number;top:number;bottom:number;editorWidth:number;measuredEditorLeft?:number}
type CapOwnerShelf = {bounds:CapSafeRect;lanes:readonly [CapOwnerLane,CapOwnerLane]};
type FittedCapViewport=Viewport&{capacitorOwnerFit?:{key:string;lanes:CapOwnerShelf['lanes']}};
const ownerFitKey=(p:CapacitorMillikanParams,v:Viewport)=>JSON.stringify([
  v.width,v.height,v.dpr,v.scale,v.offsetX,v.offsetY,p.switchMode,p.groundMode,p.sourceVoltageU0,
  p.distanceMm,p.refDistanceMm,p.areaRatioS,p.refAreaRatioS,p.dielectricEr,p.refDielectricEr,p.probeFracP,p.oilDropEnabled,
]);
export function fittedCapacitorOwnerLanes(p:CapacitorMillikanParams,v?:Viewport){
  const fitted=(v as FittedCapViewport|undefined)?.capacitorOwnerFit;
  return v&&fitted?.key===ownerFitKey(p,v)?fitted.lanes:undefined;
}
/** A host grant from the current *manual* canvas frame, in CSS pixels. It
 * does not derive zoom, host clipping, panels or handle bounds from guesses. */
export interface CapOwnerViewport {
  readonly clip: CapSafeRect;
  readonly occupied: readonly CapSafeRect[];
}

const EDITOR_WIDTH=148, EDITOR_HEIGHT=74, CHIP_WIDTH=114, CHIP_HEIGHT=30, GAP=8;
const STEP_X=CHIP_WIDTH+GAP;
const CLEARANCE=6;
const safeRect=(r:CapSafeRect)=>[r.left,r.top,r.right,r.bottom].every(Number.isFinite)&&r.right>r.left&&r.bottom>r.top;
const disjoint=(a:CapSafeRect,b:CapSafeRect)=>a.right+CLEARANCE<=b.left||a.left>=b.right+CLEARANCE||a.bottom+CLEARANCE<=b.top||a.top>=b.bottom+CLEARANCE;

export function placeManualCapacitorOwnerLanes(
  p:CapacitorMillikanParams,v:Viewport,granted:CapOwnerViewport
):readonly [CapOwnerLane,CapOwnerLane] | undefined {
  if(p.oilDropEnabled||p.switchMode!=='closed-const-u'||v.width<320||v.width>420||v.height<410||v.height<.90*v.width)return;
  if(!safeRect(granted.clip)||granted.occupied.some(r=>!safeRect(r)))return;
  const clip={left:Math.max(0,granted.clip.left),right:Math.min(v.width,granted.clip.right),
    top:Math.max(0,granted.clip.top),bottom:Math.min(v.height,granted.clip.bottom)};
  if(!safeRect(clip))return;
  // Worst-case labels include all known layers. Separately enclose unboxed
  // plate charge glyphs and force arrows over the complete plate envelope.
  const state=createInitialState(p),layout=capacitorLayout(state,p,v,allLayers);
  const top=layout.boxes.find(x=>x.id==='top-plate'),bottom=layout.boxes.find(x=>x.id==='bottom-plate');
  if(!top||!bottom)return;
  const apparatus={
    left:Math.min(top.left,bottom.left)-6,right:Math.max(top.right,bottom.right)+6,
    top:Math.min(top.top,bottom.top)-layout.glyphOffset-8,bottom:Math.max(top.bottom,bottom.bottom)+layout.glyphOffset+8,
  };
  const ink=[...layout.boxes,apparatus],busy=[...ink,...granted.occupied];
  // One editor opens at a time. Test each conservative trigger and editor
  // separately so two labels can straddle a narrow central science caption.
  // Keep both controls available in either editor state and model the host's
  // existing clamp at the right edge rather than moving the science.
  const spanY=EDITOR_HEIGHT+GAP+CHIP_HEIGHT;
  const minX=Math.ceil(Math.max(17,clip.left+CLEARANCE)),maxX=Math.floor(clip.right-CLEARANCE-CHIP_WIDTH);
  const minY=Math.ceil(clip.top+CLEARANCE);
  const maxEditorY=Math.floor(clip.bottom-CLEARANCE-EDITOR_HEIGHT),maxChipY=Math.floor(clip.bottom-CLEARANCE-CHIP_HEIGHT);
  if(minX>maxX||minY>maxEditorY||minY>maxChipY)return;
  const xCentre=(apparatus.left+apparatus.right)/2;
  const upper=Math.min(...ink.map(r=>r.top))-CLEARANCE-spanY;
  const restrict=(v:number,min:number,max:number)=>Math.max(min,Math.min(max,v));
  const xs=new Set([minX,maxX,Math.round(restrict(xCentre-STEP_X,minX,maxX)),Math.round(restrict(xCentre,minX,maxX))]);
  for(const b of busy){
    for(const x of [Math.floor(b.left-CLEARANCE-CHIP_WIDTH),Math.floor(b.left-CLEARANCE-EDITOR_WIDTH),Math.ceil(b.right+CLEARANCE)])if(x>=minX&&x<=maxX)xs.add(x);
  }
  const within=(r:CapSafeRect,guard=CLEARANCE)=>r.left>=clip.left+guard&&r.right<=clip.right-guard
    &&r.top>=clip.top+CLEARANCE&&r.bottom<=clip.bottom-CLEARANCE;
  const crosses=(r:CapSafeRect,l:number,x:number)=>l<r.right+CLEARANCE&&x>r.left-CLEARANCE;
  const options:{lane:CapOwnerLane;editor:CapSafeRect;chip:CapSafeRect;score:number}[]=[];
  for(const left of xs){
    const clampEditor=(limit:number)=>Math.max(5,Math.min(limit-EDITOR_WIDTH-5,left));
    // The host right boundary is at least clip.right; certify every
    // possible native clamp up to v.width. Use the actual 5 px editor
    // clamp; the trigger still has 6 px clip clearance.
    const eLeft=clampEditor(clip.right),eRight=clampEditor(v.width)+EDITOR_WIDTH;
    const eYs=new Set([minY,maxEditorY,Math.floor(restrict(upper,minY,maxEditorY))]);
    const cYs=new Set([minY,maxChipY]);
    for(const b of busy){
      if(crosses(b,eLeft,eRight))for(const y of [Math.floor(b.top-CLEARANCE-EDITOR_HEIGHT),Math.ceil(b.bottom+CLEARANCE)])if(y>=minY&&y<=maxEditorY)eYs.add(y);
      if(crosses(b,left,left+CHIP_WIDTH))for(const y of [Math.floor(b.top-CLEARANCE-CHIP_HEIGHT),Math.ceil(b.bottom+CLEARANCE)])if(y>=minY&&y<=maxChipY)cYs.add(y);
    }
    for(const et of eYs)for(const ct of [et+EDITOR_HEIGHT+GAP,et+EDITOR_HEIGHT+GAP+CHIP_HEIGHT+GAP,et-CHIP_HEIGHT-GAP,et-2*(CHIP_HEIGHT+GAP)])if(ct>=minY&&ct<=maxChipY)cYs.add(ct);
    for(const et of eYs){
      const editor={left:eLeft,top:et,right:eRight,bottom:et+EDITOR_HEIGHT};
      if(!within(editor,5)||!busy.every(r=>disjoint(editor,r)))continue;
      for(const ct of cYs){
        const chip={left,top:ct,right:left+CHIP_WIDTH,bottom:ct+CHIP_HEIGHT};
        if(!within(chip)||!disjoint(chip,editor)||!busy.every(r=>disjoint(chip,r)))continue;
        const score=2*Math.abs(et-upper)+Math.abs(left+CHIP_WIDTH/2-xCentre)
          +.45*Math.min(Math.abs(ct-editor.bottom),Math.abs(chip.bottom-et));
        options.push({lane:{x:left-12,y:ct+CHIP_HEIGHT/2,top:et,bottom:et+EDITOR_HEIGHT,editorWidth:EDITOR_WIDTH},editor,chip,score});
      }
    }
  }
  options.sort((a,b)=>a.score-b.score);
  let pair:{score:number;lanes:readonly [CapOwnerLane,CapOwnerLane]}|undefined;
  for(const a of options){
    if(pair&&a.score*2>=pair.score)break;
    for(const b of options){
      if(a.score>b.score)continue;
      const score=a.score+b.score;
      if(pair&&score>=pair.score)break;
      if(!disjoint(a.chip,b.chip)||!disjoint(a.editor,b.chip)||!disjoint(b.editor,a.chip))continue;
      const lanes=a.chip.left<=b.chip.left?[a.lane,b.lane] as const:[b.lane,a.lane] as const;
      pair={score,lanes};
      break;
    }
  }
  return pair?.lanes;
}

function compactOwnerShelf(p:CapacitorMillikanParams,v:Viewport,boxes:readonly CapBox[]):CapOwnerShelf|undefined{
  if(p.oilDropEnabled||v.width<320||v.width>420||v.height<410||v.height<.90*v.width||!boxes.length)return undefined;
  const left=Math.min(...boxes.map(b=>b.left))-8;
  const scienceTop=Math.min(...boxes.map(b=>b.top));
  const top=scienceTop-78, bottom=scienceTop-8, editorWidth=148;
  const chipTop=scienceTop-4, step=42;
  const lane=(i:number):CapOwnerLane=>({x:left+i*step-12,y:chipTop+15,top,bottom,editorWidth});
  return {bounds:{left:left-6,right:left+step+editorWidth+6,top:top-3,bottom:chipTop+34},lanes:[lane(0),lane(1)]};
}

export function capacitorLayout(s:CapacitorMillikanState,p:CapacitorMillikanParams,v:Viewport,layers:ReadonlySet<string>,measure:Measure=estimateCapLabel){
  const m=computeCapacitorMetrics(p),g=capacitorGeometry(p),d=g.halfD,mapper=createWorldMapper(v);
  const px=mapper.toX,py=mapper.toY,top=py(d),bottom=py(-d),plateHeight=Math.max(7,mapper.len(.065));
  // A large classroom view has spare physical space for readable text.
  // Do not change the already verified desktop span or the unrelated experiments.
  const boost=(isOpenDistanceStudy(p)||isClosedVoltageStudy(p)||p.oilDropEnabled||p.groundMode==='top')?Math.max(0,Math.min(9,Math.round(30*(classroomMarkScale(v.width,v.height)-1.26)))):0;
  const FONT=(13+boost)+'px sans-serif',BOLD='bold '+FONT;
  const glyphFont='bold '+(12+boost)+'px sans-serif',meterValueFont='bold '+(12+boost)+'px monospace';
  // The standalone offline-export canvas is a short landscape stage. Reflow
  // annotation rows only there; retain the established type sizes and geometry.
  const compactShortStage=v.width<=760&&v.height<=260;
  const portrait=v.width<=500&&v.height>=.90*v.width;
  // On a tall narrow stage the full plate width is valuable; reserve an exterior
  // charge-mark lane before the numerical captions, then a separate meter row.
  const labelHalfHeight=9+Math.ceil(boost*.6),firstRow=(compactShortStage?13:15)+Math.ceil(boost/2)+(portrait?8:0);
  const rowSpacing=Math.max((compactShortStage?19:21)+boost,2*labelHalfHeight+2);
  // On narrow portrait viewports, inward-facing polarity marks collide across
  // the small plate gap. Keep charge signs on each plate's exterior instead.
  const plateGlyphDirection=portrait?-1:1;
  const r=Math.max(27,mapper.len(.34)),meter={x:Math.max(px(g.topRight+.75),px(g.topRight)+r+24),y:py(0),r};
  const labels:CapLabel[]=[],boxes:CapBox[]=[];
  const box=(id:string,left:number,right:number,top:number,bottom:number)=>boxes.push({id,left,right,top,bottom});
  const label=(id:string,x:number,y:number,text:string,role:CapLabel['role']='ink',font=FONT)=>{
    labels.push({id,x,y,text,role,font});
    const w=measure(text,font)+6;box(id,x-w/2,x+w/2,y-labelHalfHeight,y+labelHalfHeight);
  };
  const center=px((g.topLeft+g.topRight)/2);
  if(layers.has('plates')){
    box('top-plate',px(g.topLeft)-2,px(g.topRight)+2,top-plateHeight-2,top+2);
    box('bottom-plate',px(-1.5)-2,px(1.5)+2,bottom-2,bottom+plateHeight+2);
    label('top-potential',center,top-plateHeight-firstRow,'上板 φ='+m.phiTopV.toFixed(1)+' V','ink',BOLD);
    label('overlap',center,top-plateHeight-firstRow-rowSpacing,'正对 '+(m.area*1e4).toFixed(0)+' cm² · εr='+p.dielectricEr,'muted');
    label('bottom-potential',px(0),bottom+plateHeight+firstRow,'下板 φ='+m.phiBottomV.toFixed(1)+' V'+(p.groundMode==='none'?' · 中面零势':''),'ink',BOLD);
    label('field-label',px(0),bottom+plateHeight+firstRow+rowSpacing,m.fieldEy===0?'Eᵧ=0':'Eᵧ='+m.fieldEy.toExponential(2)+' V/m','green');
    const gap='d='+p.distanceMm+' mm';
    label('gap',px(-1.74)-measure(gap,FONT)/2-12,(top+bottom)/2,gap,'muted');
    box('gap-line',px(-1.80),px(-1.68),top,bottom);
    if(p.groundMode!=='none'){
      const x=p.groundMode==='top'?g.topRight:1.5,y=p.groundMode==='top'?top:bottom,dir=p.groundMode==='top'?-1:1;
      box('ground',px(x)-2,px(x+.30)+2,Math.min(y,y+dir*mapper.len(.29))-2,Math.max(y,y+dir*mapper.len(.29))+2);
    }
  }
  const probe={x:px(g.probeX),y:py(-d+2*d*p.probeFracP)},drop={x:px(g.dropX),y:py(-d+2*d*s.dropYFrac)};
  if(layers.has('oilDrop')){
    box('probe-dot',probe.x-5,probe.x+5,probe.y-5,probe.y+5);
    label('probe',center,top-plateHeight-firstRow-2*rowSpacing,'● P · '+m.phiPV.toFixed(1)+' V','rose',BOLD);
    if(p.oilDropEnabled){
      const r=Math.max(5,mapper.len(.045));box('drop-dot',drop.x-r,drop.x+r,drop.y-r,drop.y+r);
      label('drop',px(0),bottom+plateHeight+firstRow+2*rowSpacing,s.terminal?'● 油滴 · 触板停止':'● 油滴 q=−'+Math.round(p.dropChargeSteps)+'e','gold',BOLD);
    }
  }
  if(layers.has('electrometer')){
    const meterLabelHalf=Math.max(measure('静电计 · 指针示意',FONT),measure('参考 Q 恒定',BOLD),measure('电源 U 恒定',BOLD))/2+3;
    const right=Math.max(px(g.topRight),...boxes.map(b=>b.right));
    if(portrait){
      // Schematic instrument only: keep the real electrode/probe/drop transform,
      // and move the complete gauge plus its captions to a separate lower band.
      const span=r+meterLabelHalf+12;
      meter.x=px(0)-span+r;meter.y=Math.max(bottom+plateHeight,...boxes.map(b=>b.bottom))+r+14;
      const captionX=meter.x+r+12+meterLabelHalf;
      box('meter',meter.x-r-2,meter.x+r+2,meter.y-r-2,meter.y+r+2);
      label('meter-title',captionX,meter.y-rowSpacing/2,'静电计 · 指针示意','muted');
      label('mode',captionX,meter.y+rowSpacing/2,p.switchMode==='open-const-q'?'参考 Q 恒定':'电源 U 恒定','gold',BOLD);
    }else{
      meter.x=Math.max(meter.x,right+Math.max(r+2,meterLabelHalf)+12);
      box('meter',meter.x-r-2,meter.x+r+2,meter.y-r-2,meter.y+r+2);
      label('meter-title',meter.x,meter.y+r+firstRow,'静电计 · 指针示意','muted');
      label('mode',meter.x,meter.y+r+firstRow+rowSpacing,p.switchMode==='open-const-q'?'参考 Q 恒定':'电源 U 恒定','gold',BOLD);
    }
  }
  return {labels,boxes,ownerShelf:compactOwnerShelf(p,v,boxes),meter,probe,drop,plateHeight,glyphFont,meterValueFont,glyphOffset:portrait?plateHeight+7:8+Math.ceil(boost/2),plateGlyphDirection};
}
export function capacitorContentBounds(layout:ReturnType<typeof capacitorLayout>):CapSafeRect{
  const bounds=layout.ownerShelf?[...layout.boxes,layout.ownerShelf.bounds]:layout.boxes;
  return {left:Math.min(...bounds.map(b=>b.left))-10,right:Math.max(...bounds.map(b=>b.right))+10,
    top:Math.min(...bounds.map(b=>b.top))-10,bottom:Math.max(...bounds.map(b=>b.bottom))+10};
}
export function capacitorBoundsFit(s:CapacitorMillikanState,p:CapacitorMillikanParams,v:Viewport,safe:CapSafeRect,measure:Measure=estimateCapLabel){
  const b=capacitorContentBounds(capacitorLayout(s,p,v,allLayers,measure));
  return b.left>=safe.left-.01&&b.right<=safe.right+.01&&b.top>=safe.top-.01&&b.bottom<=safe.bottom+.01;
}

/** Additional measured owner lanes for a fitted landscape teaching board.
 * These are not physical handles. The physical anchors, hit segments and
 * scientific camera remain unchanged. Keep every compact/manual path above.
 * Each slot is scoped to this precise fitted camera and current parameters. */
type LandscapeFit = Viewport & {plateControls?:{key:string;lanes:CapOwnerLane[]}};
const plateKey=(p:CapacitorMillikanParams,v:Viewport)=>JSON.stringify([ownerFitKey(p,v),p.dropStartFrac,p.dropChargeSteps]);
export function fittedPlateControls(p:CapacitorMillikanParams,v?:Viewport){
  const meta=(v as LandscapeFit|undefined)?.plateControls;
  return v&&meta?.key===plateKey(p,v)?meta.lanes:undefined;
}

function reservePlateControls(p:CapacitorMillikanParams,v:LandscapeFit,safe:CapSafeRect,q:ReturnType<typeof capacitorLayout>){
  delete v.plateControls;
  if(v.width<=500||safe.right-safe.left<445||safe.bottom-safe.top<165||q.ownerShelf)return;
  const g=capacitorGeometry(p),m=createWorldMapper(v),x=m.toX,y=m.toY,d=g.halfD;
  const left=x(g.left),right=x(g.right),top=y(d),bottom=y(-d);
  const box=(l:number,r:number,t:number,b:number):CapSafeRect=>({left:l,right:r,top:t,bottom:b});
  const point=(px:number,py:number,r=24)=>box(px-r,px+r,py-r,py+r);
  const blocked:CapSafeRect[]=[box(x(-1.74)-24,x(-1.74)+24,top-24,bottom+24),point(x(g.topLeft),top),point(q.probe.x,q.probe.y)];
  if(p.oilDropEnabled)blocked.push(point(q.drop.x,q.drop.y));
  if(p.groundMode!=='none'){
    const up=p.groundMode==='top',a=up?g.topRight:1.5,b=up?d:-d;
    blocked.push(box(x(a)-24,x(a+.2)+24,y(b+(up ? .17 : 0))-24,y(b-(up?0:.17))+24));
  }
  const busy:CapSafeRect[]=[...q.boxes];
  // Whether air or a filled dielectric, preserve the overlap edges and the
  // blue/red glow of both plates; the gap may be only a few pixels.
  busy.push(box(left-1,left+1,top,bottom),box(right-1,right+1,top,bottom));
  for(const b of q.boxes)if(b.id==='top-plate'||b.id==='bottom-plate'){
    busy.push(box(b.left-5,b.right+5,b.top-6,b.bottom+6));
  }
  for(const b of q.boxes)if(b.id==='drop-dot')busy.push(box(b.left-9,b.right+9,b.top-9,b.bottom+9));
  const field=computeCapacitorMetrics(p).fieldEy;
  if(field!==0){
    const count=Math.max(2,Math.min(6,Math.floor(m.len(g.right-g.left)/21)));
    for(let i=1;i<=count;i++){
      const xx=left+i*(right-left)/(count+1),tip=y(.62*d*Math.sign(field));
      // The head needs extra horizontal clearance only at the arrow tip.
      busy.push(box(xx-1,xx+1,y(.62*d),y(-.62*d)),point(xx,tip,5));
      for(const cy of [top+q.glyphOffset,bottom-q.glyphOffset])busy.push(point(xx,cy,8));
    }
  }
  const anchors=[{x:(left+right)/2,y:y(0),w:28}];
  if(p.switchMode==='closed-const-u'){
    // When the nominal voltage caption falls outside the measured canvas,
    // attach to the top electrode itself, never to an off-screen point.
    const label=y(d+.35);
    anchors.push({x:x(0),y:label<safe.top+15?top:label,w:30});
  }
  if(p.oilDropEnabled)anchors.push({...q.drop,w:65});
  const lanes:CapOwnerLane[]=[],chips:CapSafeRect[]=[];
  const touches=(a:CapSafeRect,b:CapSafeRect,k:number)=>a.left<b.right+k&&a.right>b.left-k&&a.top<b.bottom+k&&a.bottom>b.top-k;
  // The trigger's real width differs from the host's 114px handle exclusion.
  // Give both rectangles their own test. Evaluate all extrema of the free
  // intervals incl. narrow corridors between arrows, at ordinary CSS pixels.
  // Half a pixel remains for the difference between the actual measured
  // 27.42/29.59/64.02px triggers and their integer ceilings (150px limit).
  const slots=(width:number,height:number,ax:number,ay:number,trigger:boolean)=>{
    const xs=new Set<number>(),ys=new Set<number>();
    const minX=Math.ceil(Math.max(safe.left+1,18)),maxX=Math.floor(safe.right-(trigger?CHIP_WIDTH:width)-1);
    const minY=Math.ceil(safe.top+1),maxY=Math.floor(safe.bottom-height-1);
    const add=(list:Set<number>,z:number,lo:number,hi:number)=>{
      for(const v of [Math.floor(z),Math.ceil(z)])if(v>=lo&&v<=hi)list.add(v);
    };
    const sx=(u:number)=>add(xs,u,minX,maxX),sy=(u:number)=>add(ys,u,minY,maxY);
    sx(minX);sx(maxX);sx(ax-width/2);sy(minY);sy(maxY);sy(ay-height/2);
    for(const b of [...busy,...chips]){
      if(!b)continue;
      sx(b.right+3);sx(b.left-width-3);sy(b.bottom+3);sy(b.top-height-3);
    }
    if(trigger)for(const b of blocked){
      sx(b.right+1);sx(b.left-CHIP_WIDTH-1);sy(b.bottom+1);sy(b.top-height-1);
    }
    let score=Infinity,best:CapSafeRect|undefined;
    for(const l of xs)for(const t of ys){
      const dx=l+width/2-ax,dy=t+height/2-ay,cost=dx*dx+dy*dy;
      if(cost>=score||(trigger&&cost>149.5*149.5))continue;
      const b=box(l,l+width,t,t+height);
      if(trigger&&blocked.some(o=>touches(o,{...b,right:l+CHIP_WIDTH},1)))continue;
      if(busy.some(o=>touches(o,b,3))||chips.some(o=>touches(o,b,3)))continue;
      score=cost;best=b;
    }
    return best;
  };
  for(const [i,a]of Array.from(anchors.entries()).reverse()){
    const b=slots(a.w,CHIP_HEIGHT,a.x,a.y,true);
    if(!b)return;
    chips[i]=b;
  }
  for(const [i,b]of chips.entries()){
    const cx=(b.left+b.right)/2,cy=(b.top+b.bottom)/2;
    // Only one popover can be open. A wide editor must not force a trigger
    // away from its own object, or cover the labels under a narrow trigger.
    const h=(i===2?slots(164,174,cx,cy,false):undefined)??slots(148,76,cx,cy,false)??slots(132,72,cx,cy,false);
    if(!h)return;
    lanes[i]={x:b.left-12,y:cy,top:h.top,bottom:h.bottom,editorWidth:h.right-h.left,measuredEditorLeft:h.left};
  }
  v.plateControls={key:plateKey(p,v),lanes};
}

export function fitCapacitorViewport(p:CapacitorMillikanParams,v:Viewport,safe:CapSafeRect,measure:Measure=estimateCapLabel):Viewport|null{
  const w=safe.right-safe.left,h=safe.bottom-safe.top;
  if(w<220||h<160)return null;
  const s=createInitialState(p);
  const bounds=(scale:number)=>capacitorContentBounds(capacitorLayout(s,p,{...v,scale,offsetX:0,offsetY:0},allLayers,measure));
  let lo=.0001,hi=20;
  const small=bounds(lo);if(small.right-small.left>w||small.bottom-small.top>h)return null;
  // Bounding dimensions are monotone with scale. Reserve all annotation rows
  // even before a drop is released. A binary fit needs no physics or DOM mutation.
  for(let i=0;i<36;i++){
    const mid=(lo+hi)/2,b=bounds(mid);
    if(b.right-b.left<=w-4&&b.bottom-b.top<=h-4)lo=mid;else hi=mid;
  }
  const b=bounds(lo);
  const fitted:FittedCapViewport={...v,scale:lo,offsetX:(safe.left+safe.right-b.left-b.right)/2,
    offsetY:(safe.top+safe.bottom-b.top-b.bottom)/2};
  delete fitted.capacitorOwnerFit;
  const layout=capacitorLayout(s,p,fitted,allLayers,measure),shelf=layout.ownerShelf;
  if(shelf&&shelf.bounds.left>=safe.left&&shelf.bounds.right<=safe.right&&shelf.bounds.top>=safe.top&&shelf.bounds.bottom<=safe.bottom){
    const chipsClear=shelf.lanes.every(lane=>{
      const left=lane.x+12,right=left+38,top=lane.y-15,bottom=top+30;
      return layout.boxes.every(b=>right+4<=b.left||left>=b.right+4||bottom+4<=b.top||top>=b.bottom+4);
    });
    // Exact measured canvas, physical input and transform must still match
    // when the already-shared scalar positioning asks for the certified slot.
    if(chipsClear)fitted.capacitorOwnerFit={key:ownerFitKey(p,fitted),lanes:shelf.lanes};
  }
  if(measure!==estimateCapLabel)reservePlateControls(p,fitted,safe,layout);
  return fitted;
}
export function capacitorInitialView(p:CapacitorMillikanParams,v:{width:number;height:number}){
  const full={...v,dpr:1,scale:1,offsetX:0,offsetY:0};
  const fit=fitCapacitorViewport(p,full,{left:30,right:v.width-30,top:28,bottom:v.height-28})??full;
  return {scale:fit.scale,offsetRatioX:fit.offsetX/v.width,offsetRatioY:fit.offsetY/v.height};
}
