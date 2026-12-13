import {createWorldMapper,resolveAndDrawLabels,resolveLabelBoxes,type CanvasLabel,type DiagramPrimitive,type DiagramIR,type Viewport} from '@physforge/sim-sdk';
import {extractIsolines} from '@physforge/physics-core';
import {DX,WALL_I,SCREEN_I,SOURCE_I,CENTER_J,GRID_NX,GRID_NY,SPONGE_CELLS,type WaveFdtdParams,type WaveFdtdState} from './engine.js';
export const gridX=(i:number)=>(i-WALL_I)*DX;
export const gridY=(j:number)=>(CENTER_J-j)*DX;
const tank={minX:gridX(0)-DX/2,maxX:gridX(GRID_NX-1)+DX/2,minY:gridY(GRID_NY-1)-DX/2,maxY:gridY(0)+DX/2};
const profile={minX:tank.maxX+.38,maxX:tank.maxX+2.45,minY:tank.minY,maxY:tank.maxY};
export function rippleDiagramBounds(){return {minX:tank.minX-.52,maxX:profile.maxX+.35,minY:tank.minY-.7,maxY:tank.maxY+1.95};}
type Tone='ink'|'axis'|'wall'|'sponge'|'source'|'screen'|'profile'|'medium'|'muted';
type Mark={primitive:DiagramPrimitive;tone:Tone};
const allLayers=new Set(['waveField','screenProfile']);
export function screenProfilePoints(s:WaveFdtdState){
  if(s.screenAverageSamples===0||!s.allFinite||!s.geometry.valid)return [];
  let max=0;for(let j=SPONGE_CELLS;j<GRID_NY-SPONGE_CELLS;j++)max=Math.max(max,s.screenIntensity[j]!);
  return Array.from({length:GRID_NY-2*SPONGE_CELLS},(_,k)=>{const j=k+SPONGE_CELLS;return {x:profile.minX+(max>0?s.screenIntensity[j]!/max:0)*(profile.maxX-profile.minX),y:gridY(j)};});
}
export function rippleScene(s:WaveFdtdState,p:WaveFdtdParams,layers:ReadonlySet<string>=allLayers):Mark[]{
  const out:Mark[]=[],g=s.geometry,add=(primitive:DiagramPrimitive,tone:Tone)=>out.push({primitive,tone}),
  line=(x1:number,y1:number,x2:number,y2:number,tone:Tone,dashed=false)=>add({kind:'line',x1,y1,x2,y2,dashed},tone),
  text=(x:number,y:number,text:string,tone:Tone='ink')=>add({kind:'text',x,y,text,align:'middle'},tone),
  rect=(x:number,y:number,width:number,height:number,tone:Tone,dashed=false,hatch=false)=>add({kind:'rect',x,y,width,height,dashed,hatch},tone),
  poly=(points:{x:number;y:number}[],tone:Tone)=>{if(points.length>1)add({kind:'polyline',points},tone);};
  rect(tank.minX,tank.minY,tank.maxX-tank.minX,tank.maxY-tank.minY,'axis');
  if(!g.valid){
    const mid=(tank.minX+tank.maxX)/2,wallX=gridX(WALL_I);
    line(wallX,tank.minY,wallX,tank.maxY,'wall',true);
    if(p.mode==='double-slit'){
      const finiteRequest=Number.isFinite(g.requestedSeparation)&&Number.isFinite(g.requestedWidth);
      if(finiteRequest){
        const halfSep=.5*g.requestedSeparation*DX,halfW=.5*g.requestedWidth*DX;
        for(const sign of [-1,1]){
          const yc=sign*halfSep;
          line(wallX-.18,yc-halfW,wallX+.18,yc-halfW,'source',true);
          line(wallX-.18,yc+halfW,wallX+.18,yc+halfW,'source',true);
          line(wallX+sign*.12,yc-halfW,wallX+sign*.12,yc+halfW,'source');
        }
      }
    }
    const title=p.mode==='double-slit'?'无效双缝请求':p.mode==='single-slit'?'无效单缝请求':'无效障碍物请求';
    let reason:string;
    if(p.mode==='double-slit'){
      const gridInputs=Number.isSafeInteger(g.requestedWidth)&&g.requestedWidth>=3&&g.requestedWidth<=20
        &&Number.isSafeInteger(g.requestedSeparation)&&g.requestedSeparation>=14&&g.requestedSeparation<=52;
      reason=!gridInputs?'缝宽与中心距须为范围内整格数 · 未启动求解'
        :g.requestedWidth===g.requestedSeparation?'缝宽 = 中心距 = '+g.requestedWidth+' 格 · 两缝相接，未启动求解'
        :g.requestedWidth>g.requestedSeparation?'缝宽 '+g.requestedWidth+' 格 > 中心距 '+g.requestedSeparation+' 格 · 未启动求解'
          :'双缝超出有效网格范围 · 未启动求解';
    }else{
      const label=p.mode==='single-slit'?'实际开口宽度':'障碍物半宽';
      reason=Number.isSafeInteger(g.requestedWidth)&&g.requestedWidth>=3&&g.requestedWidth<=20
        ?label+'超出有效网格 · 未启动求解':label+'须为3–20格整值 · 未启动求解';
    }
    text(mid,tank.maxY+1.45,'二维波动池 · '+title,'ink');
    text(mid,tank.maxY+.60,reason,'source');
    return out;
  }
  rect(gridX(SPONGE_CELLS)-DX/2,gridY(GRID_NY-SPONGE_CELLS-1)-DX/2,(GRID_NX-2*SPONGE_CELLS)*DX,(GRID_NY-2*SPONGE_CELLS)*DX,'sponge',true);
  text((tank.minX+tank.maxX)/2,tank.maxY+.62,'二维波动池 · '+(p.mode==='double-slit'?'双缝干涉':p.mode==='single-slit'?'单缝衍射':p.mode==='obstacle-diffraction'?'障碍绕射':'斜界面折射'));
  text((tank.minX+tank.maxX)/2,tank.maxY+.31,'200 × 150 网格 · Δx=0.05 m · 场时刻 '+s.fieldTime.toFixed(3)+' s','muted');
  {
    for(const r of g.blockedRuns)rect(gridX(WALL_I-1)-DX/2,gridY(r.lastJ)-DX/2,3*DX,(r.lastJ-r.firstJ+1)*DX,'wall',false,true);
    if(p.mode==='refraction-prism'){
      const points:{x:number;y:number}[]=[];
      for(let j=0;j<GRID_NY;j++){
        const x=gridX(g.boundaryI[j]!)-DX/2;points.push({x,y:gridY(j)+DX/2},{x,y:gridY(j)-DX/2});
      }
      poly(points,'medium');
      text(-1.75,2.55,'介质 1 · c₀','medium');text(2.15,2.55,'介质 2 · c₀/n','medium');
    }
    line(gridX(SOURCE_I),gridY(g.sourceFirstJ),gridX(SOURCE_I),gridY(g.sourceLastJ),'source');
    text(gridX(SOURCE_I),tank.maxY-.27,'驱动线','source');
    for(const [i,a] of g.apertures.entries())text(gridX(WALL_I)+.43,gridY(a.centerJ),'S'+(i+1),'source');
    if(g.apertures.length===2){
      const a=g.apertures[0]!,b=g.apertures[1]!,x=gridX(WALL_I)-.5,ya=gridY(a.centerJ),yb=gridY(b.centerJ);
      line(x,ya,x,yb,'source');line(x-.13,ya,x+.13,ya,'source');line(x-.13,yb,x+.13,yb,'source');
      text(x-.55,(ya+yb)/2,'d='+ (g.separationCells*DX).toFixed(2)+' m','source');
    }
  }
  line(gridX(SCREEN_I),tank.minY,gridX(SCREEN_I),tank.maxY,'screen',true);
  text(gridX(SCREEN_I),tank.maxY-.27,'接收屏','screen');
  line(gridX(WALL_I),tank.minY-.15,gridX(SCREEN_I),tank.minY-.15,'axis');
  line(gridX(WALL_I),tank.minY-.24,gridX(WALL_I),tank.minY-.07,'axis');line(gridX(SCREEN_I),tank.minY-.24,gridX(SCREEN_I),tank.minY-.07,'axis');
  text((gridX(WALL_I)+gridX(SCREEN_I))/2,tank.minY-.39,'L=5.50 m','muted');
  text(tank.minX+.72,tank.minY-.39,'海绵层：虚框之外','muted');
  if(layers.has('screenProfile')){
    rect(profile.minX,profile.minY,profile.maxX-profile.minX,profile.maxY-profile.minY,'axis');
    text((profile.minX+profile.maxX)/2,profile.maxY+.57,'屏幕均方位移 ⟨u²⟩','profile');
    const o=s.screenAverageSamples>0&&g.valid&&s.allFinite;
    if(o){
      const points=screenProfilePoints(s);poly(points,'profile');
      let peak=0;for(let j=SPONGE_CELLS;j<GRID_NY-SPONGE_CELLS;j++)peak=Math.max(peak,s.screenIntensity[j]!);
      text((profile.minX+profile.maxX)/2,profile.maxY+.25,'峰值 '+peak.toExponential(2),'muted');
      text((profile.minX+profile.maxX)/2,profile.minY-.39,'横轴 0 → 峰值','muted');
    }else{
      text((profile.minX+profile.maxX)/2,.3,'尚未开始平均','muted');
      text((profile.minX+profile.maxX)/2,-.1,'等待 t ≥ '+s.averageStartTime.toFixed(2)+' s','muted');
    }
    for(let y=-3;y<=3;y++){line(profile.minX-.1,y,profile.minX,y,'axis');text(profile.minX-.24,y,String(y),'muted');}
    text(profile.minX-.24,profile.maxY+.1,'y/m','muted');
    // Both profile and physical screen use exactly the same world y.
    for(const y of [-2,0,2])line(gridX(SCREEN_I),y,profile.minX,y,'muted',true);
  }
  return out;
}
function stockDoubleSlitInk(p:WaveFdtdParams):boolean{
  return p.mode==='double-slit'&&(p.waveSpeed===1||p.waveSpeed===2)&&p.wavelengthCells===10&&p.slitWidthCells===5&&p.slitSepCells===30&&p.amplitude===1;
}
function stockObstacleInk(p:WaveFdtdParams):boolean{
  return p.mode==='obstacle-diffraction'&&p.waveSpeed===1&&p.wavelengthCells===12&&p.slitWidthCells===5&&p.slitSepCells===28&&p.amplitude===1;
}
function stockRefractionInk(p:WaveFdtdParams):boolean{
  return p.mode==='refraction-prism'&&p.waveSpeed===1&&p.refractiveIndexN===1.75&&p.wavelengthCells===11&&p.amplitude===1;
}
export function rippleExport(s:WaveFdtdState,p:WaveFdtdParams):DiagramIR{
  const marks=rippleScene(s,p);
  const relocateStockSlits=stockDoubleSlitInk(p)&&s.geometry.apertures.length===2;
  const printable=relocateStockSlits?marks.filter(({primitive:m})=>m.kind!=='text'||m.text!=='S1'&&m.text!=='S2'&&!m.text.startsWith('d=')):marks;
  if(relocateStockSlits){
    const [upper,lower]=s.geometry.apertures,y=(j:number)=>{const a=gridY(j);return (a>=0?'+':'−')+Math.abs(a).toFixed(2);};
    printable.push({tone:'ink',primitive:{kind:'text',x:tank.minX+.2,y:tank.maxY+.16,align:'start',
      text:'S1 '+y(upper!.centerJ)+' m · S2 '+y(lower!.centerJ)+' m · d='+(s.geometry.separationCells*DX).toFixed(2)+' m'}});
  }
  if(stockObstacleInk(p))printable.push({tone:'ink',primitive:{kind:'text',x:tank.minX+.2,y:tank.maxY+.16,align:'start',
    text:'障碍物总宽 a='+(s.geometry.widthCells*DX).toFixed(2)+' m · λ='+(p.wavelengthCells*DX).toFixed(2)+' m'}});
  const primitives=printable.map(({primitive:m}):DiagramPrimitive=>
    !s.geometry.valid&&p.mode==='double-slit'&&m.kind==='text'
      ? {...m,kind:'mathLabel',fontSize:m.y===.69?32:30}
      : stockRefractionInk(p)&&m.kind==='text'?{...m,kind:'mathLabel',fontSize:m.text.startsWith('二维波动池')?21:16}:m);
  const contours:DiagramPrimitive[]=[];
  if(s.geometry.valid&&s.allFinite&&p.amplitude>0&&s.maxAmplitude>0){
    const levels=[-.7,-.35,.35,.7].map(v=>v*p.amplitude);
    for(const contour of extractIsolines(s.fieldSnapshot,GRID_NX,GRID_NY,{xMin:gridX(0),xMax:gridX(GRID_NX-1),yMin:0,yMax:(GRID_NY-1)*DX},levels))
      for(const seg of contour.segments)contours.push({kind:'line',x1:seg.a.x,y1:CENTER_J*DX-seg.a.y,x2:seg.b.x,y2:CENTER_J*DX-seg.b.y,dashed:contour.level<0});
  }
  return {width:1200,height:780,viewBox:rippleDiagramBounds(),title:'二维波动池 · '+p.mode,primitives:[...contours,...primitives],metadata:{mode:p.mode,fieldTime:String(s.fieldTime),notes:'实际网格几何、实际屏幕均方位移曲线及非零场快照等值线；正负等值线用实虚区分，不含伪彩栅格。'}};
}
type Safe={left:number;right:number;top:number;bottom:number};
export function fitRippleViewport(v:Viewport,safe:Safe):Viewport|null{
  const b=rippleDiagramBounds(),w=safe.right-safe.left,h=safe.bottom-safe.top;if(w<60||h<60)return null;
  const ppm=Math.min((w-24)/(b.maxX-b.minX),(h-20)/(b.maxY-b.minY));
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),offsetX:(safe.left+safe.right)/2-v.width*.45-ppm*(b.minX+b.maxX)/2,offsetY:(safe.top+safe.bottom)/2-v.height*.5+ppm*(b.minY+b.maxY)/2};
}
export function rippleBoundsFit(v:Viewport,safe:Safe){const b=rippleDiagramBounds(),m=createWorldMapper(v),a=m.toScreen(b.minX,b.maxY),z=m.toScreen(b.maxX,b.minY);return a.x>=safe.left-1&&a.y>=safe.top-1&&z.x<=safe.right+1&&z.y<=safe.bottom+1;}
type Raster={canvas:HTMLCanvasElement;image:ImageData;last?:Float32Array;speed?:Float32Array;key?:string;};
const rasterCache=new WeakMap<object,Raster>();
export function rippleColor(u:number,scale:number,paper:boolean):[number,number,number]{
  const q=Math.max(-1,Math.min(1,u/scale)),a=Math.abs(q),base=paper?[242,246,250]:[10,27,43],end=q>=0?(paper?[0,100,146]:[76,220,247]):(paper?[171,29,87]:[247,95,155]);
  return [Math.round(base[0]!+(end[0]!-base[0]!)*a),Math.round(base[1]!+(end[1]!-base[1]!)*a),Math.round(base[2]!+(end[2]!-base[2]!)*a)];
}
type LegendRect={left:number;right:number;top:number;bottom:number};
type LegendTextMetrics=Pick<TextMetrics,'width'>&Partial<Pick<TextMetrics,'actualBoundingBoxLeft'|'actualBoundingBoxRight'|'actualBoundingBoxAscent'|'actualBoundingBoxDescent'>>;
type LegendEndpoint={text:string;x:number;y:number;ink:LegendRect};
const legendGap=8;
const crosses=(a:LegendRect,b:LegendRect)=>a.left<b.right&&a.right>b.left&&a.top<b.bottom&&a.bottom>b.top;

/** Position only the single-slit displacement legend's existing signed numbers in canvas-local CSS pixels.
 * Verified pre-change 1440x900 source: GitHub run 47044327988, artifact 15689869466,
 * 44-period original SHA256 749118a5fc427cc18f72bb53e0ef0a597b9142f803747bbf5e39ae28f45dad2e.
 * Same ramp/ink intersection at 4/8/12/16/20/28/36/44 periods; no physics or export changes here.
 */
export function fitSingleSlitLegend(
  band:LegendRect,v:Pick<Viewport,'width'|'height'>,peers:readonly LegendRect[],scale:number,
  measure:(text:string,font:string)=>LegendTextMetrics,exactStockLane=false
):{endpoints:readonly [LegendEndpoint,LegendEndpoint];font:string;lane:'inline'|'below'|'above'}|null{
  const safe={left:legendGap,right:v.width-legendGap,top:legendGap,bottom:v.height-legendGap};
  if(!crosses(band,safe)||safe.left>=safe.right||safe.top>=safe.bottom)return null;
  const paddedBand={left:band.left-legendGap,right:band.right+legendGap,top:band.top-legendGap,bottom:band.bottom+legendGap};
  const fits=(a:LegendRect)=>a.left>=safe.left&&a.right<=safe.right&&a.top>=safe.top&&a.bottom<=safe.bottom
    &&!crosses(a,paddedBand)&&!peers.some(b=>crosses(a,b));
  const value=scale.toFixed(2),negative='−'+value,positive='+'+value;
  const audiencePx=Math.min(22,Math.max(14,Math.round(Math.min(v.width,v.height)/90)));
  for(const px of new Set([audiencePx,14,12])){
    const font='600 '+px+'px system-ui, sans-serif';
    const read=(text:string)=>{
      const m=measure(text,font),half=(Number.isFinite(m.width)&&m.width>0?m.width:px*text.length)/2;
      const extent=(actual:number|undefined,fallback:number)=>Math.ceil(typeof actual==='number'&&Number.isFinite(actual)?Math.max(0,actual):fallback)+1; // edge antialias reserve
      const xInk=Number.isFinite(m.actualBoundingBoxLeft)&&Number.isFinite(m.actualBoundingBoxRight)
        &&(m.actualBoundingBoxLeft!+m.actualBoundingBoxRight!)>0;
      const yInk=Number.isFinite(m.actualBoundingBoxAscent)&&Number.isFinite(m.actualBoundingBoxDescent)
        &&(m.actualBoundingBoxAscent!+m.actualBoundingBoxDescent!)>0;
      return {left:extent(xInk?m.actualBoundingBoxLeft:undefined,half),right:extent(xInk?m.actualBoundingBoxRight:undefined,half),
        top:extent(yInk?m.actualBoundingBoxAscent:undefined,px*.7),bottom:extent(yInk?m.actualBoundingBoxDescent:undefined,px*.7)};
    };
    const n=read(negative),p=read(positive);
    const at=(text:string,x:number,y:number,ink:typeof n):LegendEndpoint=>
      ({text,x,y,ink:{left:x-ink.left,right:x+ink.right,top:y-ink.top,bottom:y+ink.bottom}});
    const pair=(xn:number,xp:number,y:number,lane:'inline'|'below'|'above')=>{
      const a=at(negative,xn,y,n),b=at(positive,xp,y,p);
      return fits(a.ink)&&fits(b.ink)&&a.ink.right+legendGap<=b.ink.left?{endpoints:[a,b] as const,font,lane}:null;
    };
    const inline=pair(band.left-legendGap-n.right,band.right+legendGap+p.left,(band.top+band.bottom)/2,'inline');
    if(inline)return inline;
    // Separate bounded rails when a side column is occupied. Both full signed values stay
    // ordered by ramp side and travel together, never independently auto-nudged over the paint.
    const separation=n.right+p.left+legendGap,first=safe.left+n.left,last=safe.right-p.right;
    if(first+separation>last)continue;
    const xn=Math.max(first,Math.min(last-separation,band.left)),xp=Math.max(xn+separation,Math.min(last,band.right));
    for(const extra of [0,8,16,24]){
      for(const dx of exactStockLane?[0,16,-16,32,-32,48,-48,64,-64,80,-80]:[0]){
        const below=pair(xn+dx,xp+dx,band.bottom+legendGap+Math.max(n.top,p.top)+extra,'below');
        if(below)return below;
        const above=pair(xn+dx,xp+dx,band.top-legendGap-Math.max(n.bottom,p.bottom)-extra,'above');
        if(above)return above;
      }
    }
  }
  // An off-screen/extremely clipped manually panned scene can lack any complete two-label lane.
  // Do not draw a misleading one-sign or cropped numeric range in that case.
  return null;
}


/** Keep only the single-slit grid-status line clear of the painted tank.
 * A default 22px label box can push the 11px line down across the wall in
 * an otherwise properly fit compact canvas. Use actual ink, not that box. */
export function fitSingleSlitGridCaption(
  caption:{x:number;y:number;ink:LegendRect},tankBox:LegendRect,viewport:Pick<Viewport,'width'|'height'>,
  peers:readonly LegendRect[]
):{x:number;y:number}|null{
  const margin=8, tankGap=4, peerGap=2;
  const a=caption.x-caption.ink.left,b=caption.ink.right-caption.x,t=caption.y-caption.ink.top,k=caption.ink.bottom-caption.y;
  const loX=margin+a,hiX=viewport.width-margin-b,loY=margin+t;
  const hiY=Math.min(viewport.height-margin,tankBox.top-tankGap)-k;
  if(loX>hiX||loY>hiY)return null;
  const clamp=(x:number,lo:number,hi:number)=>Math.max(lo,Math.min(x,hi));
  const at=(x:number,y:number):LegendRect=>({left:x-a,right:x+b,top:y-t,bottom:y+k});
  const protectedPeers=peers.map(r=>({left:r.left-peerGap,right:r.right+peerGap,top:r.top-peerGap,bottom:r.bottom+peerGap}))
    .filter(r=>r.bottom>margin&&r.top<tankBox.top-tankGap);
  const tryAt=(x:number,y:number)=>{
    if(x<loX||x>hiX||y<loY||y>hiY)return false;
    return !protectedPeers.some(r=>crosses(r,at(x,y)));
  };
  if(tryAt(caption.x,caption.y))return {x:caption.x,y:caption.y};
  const xs=[clamp(caption.x,loX,hiX),...protectedPeers.flatMap(r=>[r.left-b,r.right+a])]
    .filter((x,i,list)=>x>=loX&&x<=hiX&&list.indexOf(x)===i)
    .sort((x,y)=>Math.abs(x-caption.x)-Math.abs(y-caption.x));
  const ys=[clamp(caption.y,loY,hiY),hiY,loY,...protectedPeers.flatMap(r=>[r.top-k,r.bottom+t])]
    .filter((y,i,list)=>y>=loY&&y<=hiY&&list.indexOf(y)===i)
    .sort((x,y)=>Math.abs(x-caption.y)-Math.abs(y-caption.y));
  for(const x of xs)for(const y of ys)if(tryAt(x,y))return {x,y};
  // At extreme manual pans, retain the old label rather than hide an actual time.
  return null;
}

function drawSingleSlitCanvasLabels(
  ctx:CanvasRenderingContext2D,labels:readonly CanvasLabel[],band:LegendRect|undefined,scale:number,color:string,
  v:Viewport,m:ReturnType<typeof createWorldMapper>,showProfile:boolean,exactStockLane=false
){
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';
  const defaultFont='600 13px system-ui, sans-serif';
  const measureText=(text:string,font?:string)=>{ctx.font=font??defaultFont;return ctx.measureText(text);};
  // Same shared layout and exact placement/paint for the upstream labels, before the last two endpoint labels.
  const resolved=resolveLabelBoxes(labels,(text,font)=>measureText(text,font).width,v.width,v.height);
  const fromBox=({x,y,width,height}:{x:number;y:number;width:number;height:number})=>
    ({left:x-width/2,right:x+width/2,top:y-height/2,bottom:y+height/2});
  const physicalBox=(b:typeof tank)=>({left:m.toX(b.minX),right:m.toX(b.maxX),top:m.toY(b.maxY),bottom:m.toY(b.minY)});
  const tankBounds=physicalBox(tank);
  const external=[...(v.hostLabelObstacles??[]).map(fromBox),...(v.backgroundSymbolOcclusions??[])];
  const caption=resolved.find(l=>l.id==='w02-grid-metadata');
  const ink=(l:typeof resolved[number]):LegendRect=>{
    const mm=measureText(l.text,l.font);
    const edge=(v:number,f:number)=>typeof v==='number'&&Number.isFinite(v)?Math.max(0,v)+1:f+1;
    return {left:l.x-edge(mm.actualBoundingBoxLeft,mm.width/2),right:l.x+edge(mm.actualBoundingBoxRight,mm.width/2),
      top:l.y-edge(mm.actualBoundingBoxAscent,7),bottom:l.y+edge(mm.actualBoundingBoxDescent,5)};
  };
  const topPeers=caption?resolved.filter(l=>l!==caption&&l.y-l.height/2<tankBounds.top).map(ink):[];
  const fit=caption?fitSingleSlitGridCaption({x:caption.x,y:caption.y,ink:ink(caption)},tankBounds,v,[...topPeers,...external]):null;
  const drawn=fit?resolved.map(l=>l===caption?{...l,...fit}:l):resolved;
  const peers=[...drawn.map(exactStockLane?ink:fromBox),...external,tankBounds];
  if(showProfile)peers.push(physicalBox(profile));
  for(const label of drawn){ctx.font=label.font??defaultFont;ctx.fillStyle=label.color;ctx.fillText(label.text,label.x,label.y);}
  const layout=band?fitSingleSlitLegend(band,v,peers,scale,measureText,exactStockLane):null;
  if(layout){
    ctx.font=layout.font;ctx.fillStyle=color;
    for(const label of layout.endpoints)ctx.fillText(label.text,label.x,label.y);
  }
  ctx.restore();
}

type CaptionMetrics={y:number;ascent:number;descent:number};
/** Equality warning and title must both remain above the painted tank. */
export function fitTouchingWarningRows(height:number,tankTop:number,title:CaptionMetrics,warning:CaptionMetrics){
  const margin=8,gap=5;
  const warningTopMin=margin+title.ascent+title.descent+gap;
  const minWarningY=warningTopMin+warning.ascent;
  const maxWarningY=Math.min(tankTop-gap,height-margin)-warning.descent;
  if(!Number.isFinite(minWarningY)||!Number.isFinite(maxWarningY)||minWarningY>maxWarningY)return null;
  const warningY=Math.max(minWarningY,Math.min(maxWarningY,warning.y));
  const titleY=Math.max(margin+title.ascent,Math.min(warningY-warning.ascent-gap-title.descent,title.y));
  return {titleY,warningY};
}
function drawTouchingWarning(ctx:CanvasRenderingContext2D,labels:CanvasLabel[],v:Viewport,tankTop:number):boolean{
  if(labels.length!==2)return false;
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';
  const measured=labels.map(label=>{
    ctx.font=label.font??'600 13px system-ui, sans-serif';
    const m=ctx.measureText(label.text);
    const finiteEdge=(x:number,fallback:number)=>Number.isFinite(x)?Math.max(0,x)+1:fallback+1;
    const left=finiteEdge(m.actualBoundingBoxLeft,m.width/2);
    const right=finiteEdge(m.actualBoundingBoxRight,m.width/2);
    return {label,left,right,y:label.y,ascent:finiteEdge(m.actualBoundingBoxAscent,8),descent:finiteEdge(m.actualBoundingBoxDescent,5)};
  });
  const [title,warning]=measured;
  const rows=fitTouchingWarningRows(v.height,tankTop,title!,warning!);
  if(!rows||measured.some(x=>x.left+x.right+16>v.width)){ctx.restore();return false;}
  for(const [i,m] of measured.entries()){
    ctx.font=m.label.font??'600 13px system-ui, sans-serif';ctx.fillStyle=m.label.color;
    ctx.fillText(m.label.text,Math.max(8+m.left,Math.min(v.width-8-m.right,m.label.x)),i===0?rows.titleY:rows.warningY);
  }
  ctx.restore();return true;
}

/** Single-slit classroom text scales in true CSS coordinates, never DPR. */
export function singleSlitWideInkGrowth(v:Pick<Viewport,'width'|'height'>,mode:string):number{
  if(mode!=='single-slit'||!Number.isFinite(v.width)||!Number.isFinite(v.height)||v.width<1600||v.height<820)return 0;
  return Math.max(0,Math.min(9,Math.round((v.height-720)/140)));
}

export function renderRipple(ctx:CanvasRenderingContext2D,s:WaveFdtdState,p:WaveFdtdParams,v:Viewport,layers:ReadonlySet<string>){
  const m=createWorldMapper(v),paper=v.theme==='projector',scale=Math.max(.01,2*p.amplitude),colors:Record<Tone,string>=paper?{ink:'#0f172a',axis:'#64748b',wall:'#475569',sponge:'#94a3b8',source:'#a16207',screen:'#0369a1',profile:'#a16207',medium:'#047857',muted:'#475569'}:{ink:'#e2e8f0',axis:'#52677f',wall:'#94a3b8',sponge:'#658198',source:'#fbbf24',screen:'#67e8f9',profile:'#fbbf24',medium:'#86efac',muted:'#a6b9cc'};
  ctx.save();
  if(layers.has('waveField')&&s.geometry.valid&&s.allFinite){
    const a=m.toScreen(tank.minX,tank.maxY),w=m.len(tank.maxX-tank.minX),h=m.len(tank.maxY-tank.minY);
    if(typeof document!=='undefined'&&typeof ctx.drawImage==='function'){
      let r=rasterCache.get(ctx);if(!r){const canvas=document.createElement('canvas');canvas.width=GRID_NX;canvas.height=GRID_NY;const rc=canvas.getContext('2d')!;r={canvas,image:rc.createImageData(GRID_NX,GRID_NY)};rasterCache.set(ctx,r);}
      const key=paper+':'+scale;
      if(r.last!==s.fieldSnapshot||r.speed!==s.speedSnapshot||r.key!==key){
        const palette=Array.from({length:257},(_,i)=>rippleColor((i-128)*scale/128,scale,paper));
        const b=r.image.data;
        for(let k=0;k<s.fieldSnapshot.length;k++){const rgb=s.speedSnapshot[k]===0?(paper?[71,85,105]:[119,135,151]):palette[Math.max(0,Math.min(256,Math.round(128*s.fieldSnapshot[k]!/scale)+128))]!;b[4*k]=rgb[0]!;b[4*k+1]=rgb[1]!;b[4*k+2]=rgb[2]!;b[4*k+3]=255;}
        r.canvas.getContext('2d')!.putImageData(r.image,0,0);r.last=s.fieldSnapshot;r.speed=s.speedSnapshot;r.key=key;
      }
      ctx.imageSmoothingEnabled=true;ctx.drawImage(r.canvas,a.x,a.y,w,h);
    }else{
      // Headless drawing spies: still use physical world mapping, not a mock crop.
      for(let j=0;j<GRID_NY;j+=3)for(let i=0;i<GRID_NX;i+=3){
        const k=j*GRID_NX+i,rgb=rippleColor(s.fieldSnapshot[k]!,scale,paper),q=m.toScreen(gridX(i)-DX/2,gridY(j)+DX/2);
        ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.fillRect(q.x,q.y,m.len(Math.min(3,GRID_NX-i)*DX),m.len(Math.min(3,GRID_NY-j)*DX));
      }
    }
  }
  const stockDouble=stockDoubleSlitInk(p)||stockObstacleInk(p);
  const invalidOverlap=!s.geometry.valid&&p.mode==='double-slit';
  const measuredLabels=p.mode==='single-slit'||stockRefractionInk(p)||stockDouble;
  const growth=singleSlitWideInkGrowth(v,measuredLabels||!s.geometry.valid&&p.mode==='double-slit'?'single-slit':p.mode);
  const labels:CanvasLabel[]=[];
  // A numbered axis is a rigid coordinate reference, not a floating callout.
  // In single-slit mode the generic collision resolver was shifting only −1
  // sideways into the wave tank. Fit all seven labels in one measured gutter.
  const tickLeft=m.toX(tank.maxX),tickRight=m.toX(profile.minX),tickGap=tickRight-tickLeft;
  const axisTicks: {text:string;y:number}[]=[];
  let tickFont='',tickInk=0;
  const compactProfileNotes: {text:string; y:number; unit:boolean}[]=[];
  const profileWidth=m.len(profile.maxX-profile.minX);
  if(measuredLabels&&layers.has('screenProfile')&&s.geometry.valid&&tickGap>0&&tickLeft>=0&&tickRight<=v.width){
    ctx.save();
    for(let px=11+growth;px>=8;px--){
      ctx.font=`${px}px system-ui`;
      const ink=ctx.measureText('-3').width;
      if(ink+2<=tickGap){tickFont=ctx.font;tickInk=ink;break;}
    }
    ctx.restore();
  }
  for(const [i,{primitive:q,tone}] of rippleScene(s,p,layers).entries()){
    const color=colors[tone];ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=tone==='source'||tone==='profile'?2.2:tone==='wall'?1.3:1;ctx.globalAlpha=tone==='muted'?.7:1;
    if(q.kind==='text'){const a=m.toScreen(q.x,q.y),bold=tone==='ink',px=(bold?13:11)+growth;
      if(tickFont&&q.x===profile.minX-.24&&Number.isInteger(q.y)&&q.y>=-3&&q.y<=3&&q.text===String(q.y)){
        axisTicks.push({text:q.text,y:a.y});continue;
      }
      if(tickFont&&profileWidth<100&&(q.text==='y/m'||q.text==='尚未开始平均'||q.text.startsWith('等待 t ≥ '))){
        const unit=q.text==='y/m';
        // The measured peak already occupies the first in-box line. Keep the
        // unit above the profile only in the compact refraction readout.
        const unitY=m.toY(profile.maxY)+((stockRefractionInk(p)||stockDouble)&&s.screenAverageSamples>0?-9:11);
        compactProfileNotes.push({text:q.text,y:unit?unitY:a.y,unit});continue;
      }
      labels.push({id:measuredLabels&&q.text.startsWith('200 × 150 网格 ·')?'w02-grid-metadata':'w02-'+i,
        x:a.x,y:a.y,text:q.text,color,font:`${bold?'bold ':''}${px}px system-ui`,...(invalidOverlap?{height:Math.max(16,px+3)}:growth?{height:px+3}:{})});}
    else if(q.kind==='rect'){const a=m.toScreen(q.x,q.y+q.height);ctx.setLineDash(q.dashed?[5,5]:[]);if(q.hatch)ctx.fillRect(a.x,a.y,m.len(q.width),m.len(q.height));ctx.strokeRect(a.x,a.y,m.len(q.width),m.len(q.height));ctx.setLineDash([]);}
    else if(q.kind==='line'){
      const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);
      ctx.setLineDash(q.dashed?[5,4]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);
      if(tickFont&&q.dashed&&q.y1===q.y2&&q.x1===gridX(SCREEN_I)&&q.x2===profile.minX){
        const x=(tickLeft+tickRight)/2,half=Math.min(tickGap/2,tickInk/2+1);
        ctx.lineTo(x-half,a.y);ctx.moveTo(x+half,b.y);
      }
      ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
    }
    else if(q.kind==='polyline'){const a=m.toScreen(q.points[0]!.x,q.points[0]!.y);ctx.beginPath();ctx.moveTo(a.x,a.y);for(const pt of q.points.slice(1)){const b=m.toScreen(pt.x,pt.y);ctx.lineTo(b.x,b.y);}ctx.stroke();}
  }
  let singleSlitBand:LegendRect|undefined;
  if(layers.has('waveField')&&s.geometry.valid){
    const y=tank.minY-.39,x=tank.maxX-2.55;
    for(let i=0;i<48;i++){
      const rgb=rippleColor((i/47*2-1)*scale,scale,paper),a=m.toScreen(x+i*.042,y+.08);
      ctx.fillStyle='rgb('+rgb.join(',')+')';ctx.fillRect(a.x,a.y,m.len(.043),m.len(.16));
    }
    if(measuredLabels){
      const first=m.toScreen(x,y+.08),last=m.toScreen(x+47*.042,y+.08);
      singleSlitBand={left:first.x,right:last.x+m.len(.043),top:first.y,bottom:first.y+m.len(.16)};
    }else{
      const a=m.toScreen(x-.12,y),b=m.toScreen(x+2.2,y);
      labels.push({id:'negative',x:a.x,y:a.y,text:'−'+scale.toFixed(2),color:colors.muted,font:'11px system-ui'},
        {id:'positive',x:b.x,y:b.y,text:'+'+scale.toFixed(2),color:colors.muted,font:'11px system-ui'});
    }
  }
  ctx.globalAlpha=1;
  if(measuredLabels)drawSingleSlitCanvasLabels(ctx,labels,singleSlitBand,scale,colors.muted,v,m,layers.has('screenProfile'),stockDouble);
  else {
    const width=s.geometry.requestedWidth;
    const touching=invalidOverlap&&width===s.geometry.requestedSeparation&&Number.isSafeInteger(width)&&width>=14&&width<=20;
    // On extreme manually cropped views fall back to the standard readable
    // overlay rather than dropping the "not solved" warning.
    if(!touching||!drawTouchingWarning(ctx,labels,v,m.toY(tank.maxY)))resolveAndDrawLabels(ctx,labels,v.width,v.height);
  }
  if(tickFont&&axisTicks.length){
    ctx.font=tickFont;ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=colors.muted;
    const x=(tickLeft+tickRight)/2;
    for(const t of axisTicks)ctx.fillText(t.text,x,t.y);
    const noteX=tickRight+profileWidth/2;
    // The waiting line may wrap in a compact profile. Pack actual glyph boxes
    // top to bottom rather than letting the upper half cover the status above.
    let bottom=-Infinity;
    for(const note of compactProfileNotes){
      let px=11;ctx.font=`${px}px system-ui`;
      while(px>8&&ctx.measureText(note.text).width+8>profileWidth)ctx.font=`${--px}px system-ui`;
      const wrap=!note.unit&&note.text.startsWith('等待 ')&&ctx.measureText(note.text).width+8>profileWidth;
      const parts=wrap?['等待',note.text.slice(3)]:[note.text];
      for(const [i,line] of parts.entries()){
        const m=ctx.measureText(line);
        const y=Math.max(note.y+(wrap?(i?6:-6):0),bottom+3+m.actualBoundingBoxAscent);
        ctx.fillText(line,noteX,y);
        bottom=y+m.actualBoundingBoxDescent;
      }
    }
  }
  ctx.restore();
}
