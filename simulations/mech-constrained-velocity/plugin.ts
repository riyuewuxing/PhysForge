import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import {
  classroomMarkScale,
  createWorldMapper,
  defineSimulationPlugin,
  drawGlowVectorArrow,
  resolveAndDrawLabels,
  type CanvasLabel,
  type ControlHandle,
  type DiagramPrimitive,
  type LabelObstacle,
  type ParamFieldSpec,
  type ParamValue,
  type TelemetryChannelSpec,
  type Viewport
} from '@physforge/sim-sdk';
import { constrainedVelocityPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  normalizedParams,
  stepConstrainedVelocity,
  type ConstrainedVelocityParams,
  type ConstrainedVelocityState,
  type Point
} from './engine.js';

const paramSchema:readonly ParamFieldSpec<ConstrainedVelocityParams>[]=[
  {key:'mode',kind:'select',label:'关联速度模型',options:[
    {label:'岸边定滑轮收绳拉船',value:'rope-pull-boat'},{label:'直杆靠墙角下滑',value:'ladder-wall'},
    {label:'斜面推竖直轻杆',value:'wedge-rod'},{label:'双绳不等速收绳',value:'dual-rope-pull'}],defaultValue:'rope-pull-boat'},
  {key:'driveSpeed',kind:'number',label:'驱动速率 u',unit:'m/s',min:0,max:5,step:.5,defaultValue:1.5},
  {key:'heightOrLength',kind:'number',label:'几何尺寸',unit:'m',min:1,max:4,step:.2,defaultValue:1.8},
  {key:'initialAngleDeg',kind:'number',label:'初始几何倾角 θ₀',unit:'°',min:15,max:75,step:1,defaultValue:25},
  {key:'secondarySpeedRatio',kind:'number',label:'右/左收绳速率比 r',min:0,max:1.5,step:.1,defaultValue:.6},
  {key:'payloadMassKg',kind:'number',label:'载荷质量 m（仅用于重力）',unit:'kg',min:.5,max:10,step:.5,defaultValue:1}
];
type Role='structure'|'object'|'velocity'|'parallel'|'perpendicular'|'guide'|'text';
interface Item{primitive:DiagramPrimitive;role:Role}
const add=(a:Point,b:Point,k=1):Point=>({x:a.x+k*b.x,y:a.y+k*b.y});
const norm=(v:Point)=>Math.hypot(v.x,v.y);
const magnitude=(x:number)=>x.toFixed(2);
function layout(p:ConstrainedVelocityParams){
  const q=normalizedParams(p),D=q.size,a=q.initialAngleDeg*Math.PI/180;
  let minX=0,maxX=D,minY=0,maxY=D;
  if(q.mode==='rope-pull-boat'){
    maxX=D/Math.tan(a);maxY=D;
  }else if(q.mode==='ladder-wall'){
    maxX=D*1.04;maxY=Math.max(.65*D,D*Math.sin(a)*1.06);
  }else if(q.mode==='wedge-rod'){
    maxX=1.75*D;maxY=D*Math.tan(a)+.38*D;
  }else{
    minX=0;maxX=D;minY=-.5*D*Math.tan(a);maxY=0;
  }
  const geomW=Math.max(.5,maxX-minX),geomH=Math.max(.5,maxY-minY);
  const span=Math.max(1,geomW,geomH);
  const twoConstraints=q.mode!=='rope-pull-boat';
  const velR=twoConstraints?Math.max(.22*span,.34*geomH):Math.max(.22*span,.38*geomH);
  const cy=(minY+maxY)/2;
  const padLeft=q.mode==='rope-pull-boat'?Math.max(.24*span,velR*1.08):q.mode==='dual-rope-pull'?Math.max(.24*span,velR*.95):.22*span;
  const padMid=q.mode==='ladder-wall'?Math.max(.28*span,velR*1.12):Math.max(.22*span,velR*.95);
  const cx=maxX+padMid+velR*1.15;
  const minYPad=q.mode==='ladder-wall'?Math.max(.22*span,velR*1.25):q.mode==='dual-rope-pull'?Math.max(.24*span,velR*.92):.14*geomH;
  const maxYPad=q.mode==='wedge-rod'?Math.max(.22*geomH+.12,velR*1.05):q.mode==='dual-rope-pull'?Math.max(.22*span,.28*geomH+.12):.20*geomH;
  const velTop=twoConstraints?cy+velR*2.88:cy+velR*1.70;
  const velBot=twoConstraints?cy-velR*2.52:cy-velR*1.34;
  const bounds={
    minX:minX-padLeft,
    maxX:cx+velR*1.25,
    minY:Math.min(minY-minYPad,velBot),
    maxY:Math.max(maxY+maxYPad,velTop)
  };
  return {minX,maxX,minY,maxY,span,velR,cx,cy,velTop,velBot,bounds};
}
export function fitConstrainedViewport(p:ConstrainedVelocityParams,v:Viewport,safe:{left:number;right:number;top:number;bottom:number}):Viewport|null{
  const b=layout(p).bounds,{left,right,top,bottom}=safe;
  if(right-left<100||bottom-top<100)return null;
  const ppm=Math.min((right-left)/(b.maxX-b.minX),(bottom-top)/(b.maxY-b.minY));
  if(!(ppm>0&&Number.isFinite(ppm)))return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),
    offsetX:(left+right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(top+bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}
export const constrainedViewBounds=(p:ConstrainedVelocityParams)=>layout(p).bounds;
function initialCamera(p:ConstrainedVelocityParams,v:{width:number;height:number}){
  const b=layout(p).bounds,base=.24*Math.min(v.width,v.height),left=26,right=v.width>=1200?v.width-300:v.width-26;
  const top=30,bottom=v.height>=650?v.height-175:v.height-26;
  const ppm=Math.min((right-left)/(b.maxX-b.minX),(bottom-top)/(b.maxY-b.minY));
  const scale=ppm/base;
  return {scale,offsetRatioX:((left+right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width)/v.width,
    offsetRatioY:((top+bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height)/v.height};
}
/** Both output surfaces use the same world geometry and vector components. */
export function constrainedGeometry(s:ConstrainedVelocityState,p:ConstrainedVelocityParams){
  const L=layout(p),{span,velR,cx,cy}=L,D=s.size,a=s.initialAngleDeg*Math.PI/180;
  const structure:Item[]=[],vectors:Item[]=[];
  const line=(items:Item[],a:Point,b:Point,role:Role='structure',dashed=false)=>items.push({role,primitive:{kind:'line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,dashed}});
  const text=(items:Item[],at:Point,value:string,role:Role='text')=>items.push({role,primitive:{kind:'text',x:at.x,y:at.y,text:value,align:'middle'}});
  const dot=(p:Point,r=.025*span,fill=true)=>structure.push({role:fill?'object':'structure',primitive:{kind:'circle',cx:p.x,cy:p.y,r,fill}});
  const A=s.posA,B=s.posB;
  const unitSize=Math.min(span,velR*3.4);
  if(s.mode==='rope-pull-boat'){
    line(structure,{x:-.10*span,y:0},{x:L.maxX+.10*span,y:0});
    line(structure,{x:0,y:-.08*unitSize},B);line(structure,A,B);
    dot(B,.045*unitSize,false);
    const w=.10*unitSize,h=.048*unitSize;
    structure.push({role:'object',primitive:{kind:'polyline',points:[{x:A.x-w,y:A.y},{x:A.x-.06*unitSize,y:A.y-h},{x:A.x+.06*unitSize,y:A.y-h},{x:A.x+w,y:A.y}],closed:true}});
    dot(A,.018*unitSize);text(structure,{x:B.x,y:B.y+.11*unitSize},'固定滑轮');
    text(structure,{x:(A.x+B.x)/2,y:(A.y+B.y)/2+.10*unitSize},'l='+magnitude(s.ropeLength1M??0)+' m');
  }else if(s.mode==='ladder-wall'){
    line(structure,{x:0,y:0},{x:0,y:L.maxY});
    line(structure,{x:-.06*unitSize,y:0},{x:L.maxX,y:0});
    line(structure,A,B);dot(A,.026*unitSize);dot(B,.026*unitSize);
    text(structure,{x:A.x-.11*unitSize,y:A.y+.05*unitSize},'A');
    text(structure,{x:B.x+.09*unitSize,y:B.y-.09*unitSize},'B');
    text(structure,{x:(A.x+B.x)/2+.08*unitSize,y:(A.y+B.y)/2+.08*unitSize},'L='+magnitude(D)+' m');
  }else if(s.mode==='wedge-rod'){
    const apex={x:A.x,y:D*Math.tan(a)},right={x:A.x+D,y:0},tip={x:B.x,y:B.y+.34*D};
    line(structure,{x:-.06*unitSize,y:0},{x:L.maxX+.08*unitSize,y:0});
    structure.push({role:'structure',primitive:{kind:'polyline',points:[A,apex,right],closed:true}});
    line(structure,B,tip);line(structure,{x:B.x-.04*unitSize,y:B.y+.18*D},{x:B.x+.04*unitSize,y:B.y+.18*D},'guide',true);
    dot(B,.022*unitSize);text(structure,{x:A.x+.18*D,y:-.11*unitSize},'斜面 A');text(structure,{x:tip.x+.12*unitSize,y:tip.y},'竖杆 B');
  }else{
    const C=s.anchorRight!;
    line(structure,{x:-.08*unitSize,y:0},{x:D+.08*unitSize,y:0});line(structure,B,A);line(structure,C,A);
    dot(B,.04*unitSize,false);dot(C,.04*unitSize,false);dot(A,.028*unitSize);
    text(structure,{x:B.x,y:.11*unitSize},'左滑轮');text(structure,{x:C.x,y:.11*unitSize},'右滑轮');
    text(structure,{x:(A.x+B.x)/2-.12*unitSize,y:A.y/2},'l₁='+magnitude(s.ropeLength1M??0)+' m');
    text(structure,{x:(A.x+C.x)/2+.12*unitSize,y:A.y/2},'l₂='+magnitude(s.ropeLength2M??0)+' m');
  }
  const speedMax=Math.max(1e-12,norm(s.velA),norm(s.velB)),scale=(s.constraints.length>1?.78:.80)*velR/speedMax;
  const arrow=(origin:Point,v:Point,role:Role,label:string)=>{
    if(norm(v)<1e-10)return;
    const to=add(origin,v,scale);vectors.push({role,primitive:{kind:'arrow',x1:origin.x,y1:origin.y,x2:to.x,y2:to.y,label}});
  };
  arrow(A,s.velA,'velocity',s.mode==='rope-pull-boat'?'v船':s.mode==='dual-rope-pull'?'v物':'vA');
  arrow(B,s.velB,'velocity','vB');
  const titleY=L.velTop-.20*velR;
  text(vectors,{x:cx,y:titleY},'速度空间 · 同帧统一比例');
  for(const [i,c] of s.constraints.entries()){
    const y=cy+(s.constraints.length===1?0:(i===0?1.18:-1.18)*velR),o={x:cx,y};
    const end=add(o,c.parallel,scale);
    line(vectors,add(o,c.unit,-.90*velR),add(o,c.unit,.90*velR),'guide',true);
    arrow(o,c.velocity,'velocity','v');arrow(o,c.parallel,'parallel',s.mode==='wedge-rod'?'vₙ':'v∥');arrow(end,c.perpendicular,'perpendicular',s.mode==='wedge-rod'?'vₜ':'v⊥');
    text(vectors,{x:cx,y:y+(s.constraints.length===1?.98:1.02)*velR},c.label);
    text(vectors,{x:cx,y:y-(s.constraints.length===1?.98:1.00)*velR},(s.mode==='wedge-rod'?'vₙ=':'v∥=')+magnitude(c.projected)+' m/s','parallel');
  }
  if(s.terminal)text(structure,{x:(L.minX+L.maxX)/2,y:L.bounds.maxY-.08*(L.bounds.maxY-L.bounds.minY)},'边界前瞬时值 · 已停止演示');
  return {structure,vectors,bounds:L.bounds,scale};
}
function handle(s:ConstrainedVelocityState){
  const D=s.size,a=s.initialAngleDeg*Math.PI/180,A=s.posA,B=s.posB;
  const origin=s.mode==='rope-pull-boat'?B:s.mode==='wedge-rod'?{x:A.x+D,y:0}:s.mode==='dual-rope-pull'?{x:D/2,y:0}:{x:0,y:0};
  const position=s.mode==='wedge-rod'?{x:A.x,y:D*Math.tan(a)}:A;
  return {origin,position};
}
function prescribedSpeedHandle(s:ConstrainedVelocityState):ControlHandle{
  const scale=.3;
  let axis:Point,origin:Point,label:string;
  if(s.mode==='rope-pull-boat'||s.mode==='dual-rope-pull'){
    axis=s.constraints[0]!.unit;
    const other=s.posB;
    const normal={x:-axis.y,y:axis.x};
    origin={x:(s.posA.x+other.x)/2+normal.x*.12*s.size,y:(s.posA.y+other.y)/2+normal.y*.12*s.size};
    label=s.mode==='rope-pull-boat'?'u收=':'u₁收=';
  }else if(s.mode==='ladder-wall'){
    axis={x:0,y:-1};
    origin={x:-.16*s.size,y:s.posA.y/2};
    label='u_A↓=';
  }else{
    axis={x:1,y:0};
    origin={x:s.posA.x+s.size/3,y:s.size*Math.tan(s.initialAngleDeg*Math.PI/180)/3};
    label='v楔→=';
  }
  const position={x:origin.x+axis.x*scale*s.driveSpeed,y:origin.y+axis.y*scale*s.driveSpeed};
  return {id:'prescribed-speed',label:label+s.driveSpeed.toFixed(1)+' m/s',origin,position,requiredLayer:'geometry',
    hitSegment:{from:origin,to:position},handleKind:'vector',showWhenIdle:true,color:'#fb7185',
    onDrag:(wp):Record<string,ParamValue>=>{
      if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
      const requested=((wp.x-origin.x)*axis.x+(wp.y-origin.y)*axis.y)/scale;
      if(!Number.isFinite(requested))return {};
      return {driveSpeed:Math.max(0,Math.min(5,Math.round(requested*2)/2))};
    }};
}
function geometrySizeHandle(s:ConstrainedVelocityState):ControlHandle{
  const D=s.size,a=s.initialAngleDeg*Math.PI/180,minimum=s.mode==='rope-pull-boat' ? 0.5 : 1;
  const sizeFrom=(value:number)=>Number(Math.max(minimum,Math.min(4,minimum+Math.round((value-minimum)/.2)*.2)).toFixed(1));
  const make=(position:Point,label:string,read:(wp:Point)=>number):ControlHandle=>({
    id:'geometry-size',label,position,handleKind:'point',showWhenIdle:false,color:'#38bdf8',requiredLayer:'geometry',
    onDrag:(wp):Record<string,ParamValue>=>{
      if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
      const requested=read(wp);
      return Number.isFinite(requested)?{heightOrLength:sizeFrom(requested)}:{};
    }
  });
  if(s.mode==='rope-pull-boat')return make(s.posB,'H='+D.toFixed(1)+' m',wp=>wp.y);
  if(s.mode==='ladder-wall')return make(s.posB,'L='+D.toFixed(1)+' m',wp=>wp.x/Math.max(1e-12,Math.cos(a)));
  if(s.mode==='wedge-rod')return make({x:s.posA.x+D,y:0},'D='+D.toFixed(1)+' m',wp=>wp.x-s.posA.x);
  return make(s.anchorRight??{x:D,y:0},'D='+D.toFixed(1)+' m',wp=>wp.x-(s.posB?.x??0));
}
export const mechConstrainedVelocityPlugin=Object.assign(defineSimulationPlugin<ConstrainedVelocityParams,ConstrainedVelocityState>({
  meta:{id:'mech-constrained-velocity',title:'关联速度（绳拉船 / 靠墙杆 / 接触面分解）(M03)',textbookRef:'人教版 必修第二册 第五章 第1–2节',curriculumTags:['物理观念','科学思维'],difficulty:'高三一轮',version:'2.1.0'},
  defaultView:{scale:(p,v)=>initialCamera(p,v).scale,offsetRatioX:(p,v)=>initialCamera(p,v).offsetRatioX,offsetRatioY:(p,v)=>initialCamera(p,v).offsetRatioY},
  paramSchema,
  getParamFields:p=>paramSchema.filter(f=>(f.key!=='secondarySpeedRatio'||p.mode==='dual-rope-pull')&&(f.key!=='payloadMassKg'||p.mode==='rope-pull-boat'||p.mode==='dual-rope-pull')).map(f=>f.key==='heightOrLength'?{...f,label:p.mode==='rope-pull-boat'?'滑轮高度 H':p.mode==='ladder-wall'?'杆长 L':p.mode==='wedge-rod'?'斜面底长 D':'滑轮间距 D'}:f),
  presets:constrainedVelocityPresets,
  engine:{createInitialState,step:stepConstrainedVelocity,computeObservables,checkInvariants},
  layers:[{id:'geometry',label:'真实约束几何',defaultVisible:true},{id:'decomposition',label:'合速度与正交分量',defaultVisible:true}],
  telemetryChannels:[{key:'speedA',label:'A 端速率',unit:'m/s',color:'#38bdf8'},{key:'speedB',label:'B 端速率',unit:'m/s',color:'#f472b6'},{key:'angleDeg',label:'实际几何角',unit:'°',color:'#fbbf24'},{key:'projection1',label:'约束投影 1',unit:'m/s',color:'#4ade80'},{key:'target1',label:'目标投影 1',unit:'m/s',color:'#e8ba76'}],
  getTelemetryChannels:(p):readonly TelemetryChannelSpec[]=>[
    {key:'speedA',label:p.mode==='rope-pull-boat'?'船速率 v船':p.mode==='dual-rope-pull'?'物块速率 v物':'A 端速率',unit:'m/s',color:'#38bdf8'},
    {key:'speedB',label:p.mode==='wedge-rod'?'竖杆速率 vB':'B 端速率',unit:'m/s',color:'#f472b6'},
    {key:'angleDeg',label:p.mode==='wedge-rod'?'斜面倾角 α':'实际几何角 θ',unit:'°',color:'#fbbf24'},
    {key:'projection1',label:p.mode==='dual-rope-pull'?'左绳投影 v∥₁':p.mode==='wedge-rod'?'法向投影 vₙ':'约束投影 v∥',unit:'m/s',color:'#4ade80'},
    ...(p.mode==='dual-rope-pull'?[{key:'projection2',label:'右绳投影 v∥₂',unit:'m/s',color:'#a78bfa'}]:[]),
    ...(p.mode==='rope-pull-boat'?[{key:'accelBoatMag',label:'船瞬时加速度 |a船|',unit:'m/s²',color:'#fb7185'}]:[])
  ],
  getDirectScalarGroups:(p,vp)=>{
    if(p.mode!=='dual-rope-pull'||!Number.isFinite(p.heightOrLength))return [];
    return [{id:'m03-right-rope',label:'右绳收绳倍率',keys:['secondarySpeedRatio'],
      requiredLayer:'geometry',position:{x:p.heightOrLength,y:.18},
      ...(vp&&vp.width>=325&&vp.width<=355&&vp.height>=520&&vp.height<=800?
        {ownerLane:{x:6,y:22,top:41,bottom:111,editorWidth:195}}:
        vp&&vp.width>=940&&vp.width<=1050&&vp.height>=370&&vp.height<=730?
        {ownerLane:{x:6,y:92,top:6,bottom:74,editorWidth:218}}:{})}];
  },
  getControlHandles:s=>{
    if(s.t>0)return []; // This is an initial-configuration control, not a moving constraint.
    const h=handle(s);
    return [{id:'initial-angle',label:'θ₀='+s.initialAngleDeg+'°',...h,handleKind:'angle',showWhenIdle:false,color:'#fbbf24',requiredLayer:'geometry',
      onDrag:(wp):Record<string,ParamValue>=>{
        if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
        const rad=s.mode==='rope-pull-boat'?Math.atan2(s.size,Math.max(.001,wp.x)):
          s.mode==='ladder-wall'?Math.asin(Math.max(0,Math.min(1,wp.y/s.size))):
          s.mode==='wedge-rod'?Math.atan2(Math.max(0,wp.y),Math.max(.001,h.origin.x-wp.x)):
          Math.atan2(Math.max(0,-wp.y),s.size/2);
        return {initialAngleDeg:Math.max(15,Math.min(75,Math.round(rad*180/Math.PI)))};
      }},geometrySizeHandle(s),prescribedSpeedHandle(s)];
  },
  // The prescribed trajectory does not determine constraint forces. Only the
  // explicitly specified payload's gravity is known, never its net force.
  getForceVectors:(s,p)=>{
    if(s.mode!=='rope-pull-boat'&&s.mode!=='dual-rope-pull')return [];
    const raw=p.payloadMassKg,mass=Math.max(.5,Math.min(10,typeof raw==='number'&&Number.isFinite(raw)?raw:1));
    return [{id:'payload-weight',label:'载荷重力（非合力）',origin:s.posA,force:{x:0,y:-mass*CLASSROOM_GRAVITY},category:'gravity',unit:'N',color:'#fbbf24'}];
  },
  referenceFrames:[{id:'block-a',label:'A 端平移参考系',getOrigin:s=>s.posA,getVelocity:s=>s.velA}],
  sceneSerializer:{exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'mech-constrained-velocity',title:'关联速度约束分解',params}),importScene:dsl=>dsl.params as Partial<ConstrainedVelocityParams>},
  exportDiagramIR:(s,p)=>{
    const g=constrainedGeometry(s,p);
    const source=[...g.structure,...g.vectors];
    let primitives=source.map(x=>x.primitive);
    const normal=s.mode==='wedge-rod'?s.constraints[0]?.unit:undefined;
    if(normal){
      const {cy,velR}=layout(p);
      const lowerResult=primitives.find(primitive=>primitive.kind==='arrow'&&primitive.label==='v'&&primitive.y1<cy);
      primitives=source.flatMap(({primitive}):DiagramPrimitive[]=>{
        if(primitive.kind!=='arrow'||(primitive.label!=='vₜ'&&primitive.label!=='vₙ'))return [primitive];
        const {label,...arrow}=primitive;
        const upperTangent=label==='vₜ'&&primitive.y1>cy;
        // At a shallow incline the lower v and vₙ tips are both within one
        // print caption of one another. These normalized clearances amount to
        // roughly 8×14 SVG units at the nominal print-panel radius.
        const lowerNormal=label==='vₙ'&&primitive.y1<cy&&lowerResult?.kind==='arrow'&&
          primitive.x1===lowerResult.x1&&primitive.y1===lowerResult.y1&&
          Math.abs(primitive.x2-lowerResult.x2)<.085*velR&&Math.abs(primitive.y2-lowerResult.y2)<.155*velR;
        if(!upperTangent&&!lowerNormal)return [primitive];
        // Preserve the upper placement. Move only the crowded lower normal
        // caption to the right of its own shaft, not either physical endpoint.
        const dx=upperTangent ? .34*velR*normal.x:.25*velR*normal.y;
        const dy=upperTangent ? .34*velR*normal.y:-.25*velR*normal.x;
        return [arrow,{kind:'mathLabel',text:label,align:'middle',fontSize:13,
          x:(arrow.x1+arrow.x2)/2+dx,
          y:(arrow.y1+arrow.y2)/2+dy}];
      });
    }else if(s.mode==='dual-rope-pull'){
      const {cy,velR}=layout(p);
      const right=s.constraints[1];
      const lowerResult=primitives.find(primitive=>primitive.kind==='arrow'&&primitive.label==='v'&&primitive.y1<cy);
      if(right&&lowerResult?.kind==='arrow'){
        primitives=primitives.flatMap((primitive):DiagramPrimitive[]=>{
          if(primitive.kind!=='arrow'||primitive.label!=='v⊥'||primitive.y1>=cy)return [primitive];
          // Print's tip labels coincide when the two arrows approach the
          // common tip from the same x/y directions. Leave the upper triangle
          // and differently anchored labels alone.
          if(Math.hypot(primitive.x2-lowerResult.x2,primitive.y2-lowerResult.y2)>1e-9*velR||
            (primitive.x2>=primitive.x1)!==(lowerResult.x2>=lowerResult.x1)||
            (primitive.y2<=primitive.y1)!==(lowerResult.y2<=lowerResult.y1))return [primitive];
          const {label,...arrow}=primitive;
          // Place the caption outside the triangle, on the right-rope side
          // of its own perpendicular shaft. The vector endpoints stay exact.
          return [arrow,{kind:'mathLabel',text:label,align:'middle',fontSize:13,
            x:(arrow.x1+arrow.x2)/2+.30*velR*right.unit.x,
            y:(arrow.y1+arrow.y2)/2+.30*velR*right.unit.y}];
        });
      }
    }
    return {width:900,height:560,viewBox:g.bounds,title:'关联速度 · 真实几何与速度分解',primitives};
  },
  formatFormulas:s=>{
    const pair=(a:string,b:string)=>'\\begin{gathered}'+a+'\\\\'+b+'\\end{gathered}';
    const eq=s.mode==='rope-pull-boat'?'\\vec v_A\\cdot\\hat e=u':s.mode==='dual-rope-pull'?pair('\\vec v\\cdot\\hat e_1=u_1','\\vec v\\cdot\\hat e_2=u_2'):s.mode==='ladder-wall'?'\\vec v_A\\cdot\\hat e=\\vec v_B\\cdot\\hat e':'\\vec v_A\\cdot\\hat n=\\vec v_B\\cdot\\hat n';
    const law=s.mode==='rope-pull-boat'?pair('v_A=ul/x','a_A=u^2H^2/x^3'):s.mode==='ladder-wall'?'v_B=u\\tan\\theta':s.mode==='wedge-rod'?'v_B=u\\tan\\alpha':pair('l_i=l_{i0}-u_it','\\vec v=E^{-1}\\vec u');
    return [{id:'proj-eq',label:'约束全导数',latex:eq,substitutedLatex:s.constraints.map((c,i)=>'v_{'+(s.mode==='wedge-rod'?'n':'\\parallel')+(s.constraints.length>1?','+(i+1):'')+'}='+c.projected.toFixed(3)+'\\,\\mathrm{m/s}').reduce((a,b)=>pair(a,b))},
      {id:'kinematics',label:'解析瞬时速度',latex:law,substitutedLatex:pair('v_A='+norm(s.velA).toFixed(3)+'\\,\\mathrm{m/s}','v_B='+norm(s.velB).toFixed(3)+'\\,\\mathrm{m/s}')},
      ...(s.terminal?[{id:'terminal',label:s.terminal,latex:'\\text{边界前瞬时值；演示终止}'}]:[])];
  },
  renderCanvas:(ctx,s,p,vp,layers)=>{
    const L=layout(p),g=constrainedGeometry(s,p),m=createWorldMapper(vp),paper=vp.theme==='projector';
    const mark=classroomMarkScale(vp.width,vp.height);
    const fontPx=Math.round(13*mark),boldPx=Math.round(13.5*mark),badgePx=Math.round(12.5*mark);
    const palette:Record<Role,string>=paper
      ?{structure:'#334155',object:'#0369a1',velocity:'#0369a1',parallel:'#166534',perpendicular:'#9d174d',guide:'#64748b',text:'#0f172a'}
      :{structure:'#cbd5e1',object:'#67e8f9',velocity:'#38bdf8',parallel:'#4ade80',perpendicular:'#f472b6',guide:'#64748b',text:'#e2e8f0'};
    const pillBg=paper?'rgba(248,250,252,0.88)':'rgba(15,23,42,0.84)';
    const labels:CanvasLabel[]=[],panelLabels:CanvasLabel[]=[];
    const obstacles:LabelObstacle[]=[];
    const addObstacle=(wx:number,wy:number,wPx:number,hPx:number)=>{
      const q=m.toScreen(wx,wy);
      obstacles.push({x:q.x,y:q.y,width:wPx,height:hPx});
    };
    const drawAngleArc=(center:Point,startAngle:number,endAngle:number,radiusW:number,labelText:string)=>{
      const c=m.toScreen(center.x,center.y),r=Math.max(14*mark,m.len(radiusW));
      ctx.save();
      ctx.strokeStyle=paper?'rgba(180,83,9,0.75)':'rgba(251,191,36,0.75)';
      ctx.fillStyle=paper?'rgba(217,119,6,0.12)':'rgba(251,191,36,0.12)';
      ctx.lineWidth=1.6*mark;
      ctx.beginPath();ctx.moveTo(c.x,c.y);ctx.arc(c.x,c.y,r,-startAngle,-endAngle,endAngle>startAngle);ctx.closePath();ctx.fill();
      ctx.beginPath();ctx.arc(c.x,c.y,r,-startAngle,-endAngle,endAngle>startAngle);ctx.stroke();
      const mid=(startAngle+endAngle)/2,lr=r+14*mark;
      labels.push({id:'ang-'+labelText,x:c.x+Math.cos(mid)*lr,y:c.y-Math.sin(mid)*lr,text:labelText,color:paper?'#92400e':'#fbbf24',font:`600 ${badgePx}px system-ui, "Noto Sans CJK SC", sans-serif`,bgColor:pillBg});
      ctx.restore();
    };
    const drawPulley=(center:Point,rW:number)=>{
      const c=m.toScreen(center.x,center.y),r=Math.max(6*mark,m.len(rW));
      ctx.save();
      ctx.fillStyle=paper?'rgba(203,213,225,0.85)':'rgba(51,65,85,0.88)';
      ctx.strokeStyle=palette.structure;ctx.lineWidth=2*mark;
      ctx.beginPath();ctx.arc(c.x,c.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();
      ctx.fillStyle=paper?'#0f172a':'#e2e8f0';
      ctx.beginPath();ctx.arc(c.x,c.y,Math.max(2.5*mark,r*.28),0,Math.PI*2);ctx.fill();
      ctx.restore();
      obstacles.push({x:c.x,y:c.y,width:2*r+6,height:2*r+6});
    };
    const drawHatch=(x1:number,y1:number,x2:number,y2:number,dx:number,dy:number,count:number)=>{
      ctx.save();ctx.strokeStyle=paper?'rgba(71,85,105,0.35)':'rgba(148,163,184,0.28)';ctx.lineWidth=1.2*mark;
      for(let k=0;k<=count;k++){
        const t=k/Math.max(1,count),px=x1+(x2-x1)*t,py=y1+(y2-y1)*t;
        const p0=m.toScreen(px,py),p1=m.toScreen(px+dx,py+dy);
        ctx.beginPath();ctx.moveTo(p0.x,p0.y);ctx.lineTo(p1.x,p1.y);ctx.stroke();
      }
      ctx.restore();
    };

    // Rich physical environment backdrops (geometry layer)
    if(layers.has('geometry')){
      const unitSize=Math.min(L.span,L.velR*3.4),D=s.size,a=s.initialAngleDeg*Math.PI/180;
      if(s.mode==='rope-pull-boat'){
        const wL=m.toScreen(0,0),wR=m.toScreen(L.maxX+.10*L.span,0),wB=m.toScreen(0,-.14*unitSize);
        ctx.save();
        const waterGrad=ctx.createLinearGradient(0,wL.y,0,wB.y);
        waterGrad.addColorStop(0,paper?'rgba(14,165,233,0.16)':'rgba(56,189,248,0.18)');
        waterGrad.addColorStop(1,paper?'rgba(14,165,233,0.02)':'rgba(15,23,42,0.02)');
        ctx.fillStyle=waterGrad;
        ctx.fillRect(wL.x,wL.y,wR.x-wL.x,Math.max(12*mark,wB.y-wL.y));
        const shoreL=m.toScreen(-.10*L.span,D),shoreR=m.toScreen(0,-.08*unitSize);
        ctx.fillStyle=paper?'rgba(148,163,184,0.24)':'rgba(71,85,105,0.38)';
        ctx.fillRect(shoreL.x,shoreL.y,Math.max(8,shoreR.x-shoreL.x),shoreR.y-shoreL.y);
        ctx.restore();
        const A=s.posA,w=.10*unitSize,h=.048*unitSize;
        const hull=[{x:A.x-w,y:A.y},{x:A.x-.06*unitSize,y:A.y-h},{x:A.x+.06*unitSize,y:A.y-h},{x:A.x+w,y:A.y}].map(pt=>m.toScreen(pt.x,pt.y));
        ctx.save();
        const hullGrad=ctx.createLinearGradient(hull[0]!.x,hull[0]!.y,hull[2]!.x,hull[2]!.y);
        hullGrad.addColorStop(0,paper?'rgba(3,105,161,0.28)':'rgba(103,232,249,0.38)');
        hullGrad.addColorStop(1,paper?'rgba(7,89,133,0.42)':'rgba(14,116,144,0.55)');
        ctx.fillStyle=hullGrad;ctx.beginPath();hull.forEach((pt,j)=>j===0?ctx.moveTo(pt.x,pt.y):ctx.lineTo(pt.x,pt.y));ctx.closePath();ctx.fill();
        ctx.restore();
        addObstacle(A.x,A.y-h/2,Math.max(24,m.len(2*w)),Math.max(16,m.len(h)));
        drawAngleArc(A,Math.PI-s.angleDeg*Math.PI/180,Math.PI,.18*unitSize,`θ=${s.angleDeg.toFixed(1)}°`);
      }else if(s.mode==='ladder-wall'){
        drawHatch(0,0,0,L.maxY,-.06*unitSize,-.05*unitSize,10);
        drawHatch(0,0,L.maxX,0,-.05*unitSize,-.06*unitSize,12);
        const ang=s.angleDeg*Math.PI/180;
        drawAngleArc(s.posB,Math.PI-ang,Math.PI,.18*unitSize,`θ=${s.angleDeg.toFixed(1)}°`);
        addObstacle(s.posA.x,s.posA.y,18*mark,18*mark);
        addObstacle(s.posB.x,s.posB.y,18*mark,18*mark);
      }else if(s.mode==='wedge-rod'){
        const apex={x:s.posA.x,y:D*Math.tan(a)},right={x:s.posA.x+D,y:0};
        drawHatch(-.06*unitSize,0,L.maxX+.08*unitSize,0,-.04*unitSize,-.05*unitSize,14);
        const tri=[s.posA,apex,right].map(pt=>m.toScreen(pt.x,pt.y));
        ctx.save();
        const wg=ctx.createLinearGradient(tri[1]!.x,tri[1]!.y,tri[2]!.x,tri[2]!.y);
        wg.addColorStop(0,paper?'rgba(51,65,85,0.20)':'rgba(148,163,184,0.28)');
        wg.addColorStop(1,paper?'rgba(100,116,139,0.10)':'rgba(51,65,85,0.14)');
        ctx.fillStyle=wg;ctx.beginPath();tri.forEach((pt,j)=>j===0?ctx.moveTo(pt.x,pt.y):ctx.lineTo(pt.x,pt.y));ctx.closePath();ctx.fill();
        ctx.restore();
        // Vertical rod guide sleeve
        const sleeveTop=m.toScreen(s.posB.x,s.posB.y+.24*D),sleeveBot=m.toScreen(s.posB.x,s.posB.y+.12*D);
        ctx.save();ctx.strokeStyle=palette.guide;ctx.lineWidth=2*mark;
        const sw=8*mark;
        ctx.beginPath();ctx.moveTo(sleeveTop.x-sw,sleeveTop.y);ctx.lineTo(sleeveBot.x-sw,sleeveBot.y);
        ctx.moveTo(sleeveTop.x+sw,sleeveTop.y);ctx.lineTo(sleeveBot.x+sw,sleeveBot.y);ctx.stroke();ctx.restore();
        drawAngleArc(right,Math.PI-a,Math.PI,.22*D,`α=${s.initialAngleDeg.toFixed(0)}°`);
        addObstacle(s.posB.x,s.posB.y,16*mark,16*mark);
      }else{
        drawHatch(-.08*unitSize,0,D+.08*unitSize,0,.04*unitSize,.05*unitSize,12);
        const th1=Math.atan2(-s.posA.y,Math.max(1e-6,s.posA.x)),th2=Math.atan2(-s.posA.y,Math.max(1e-6,D-s.posA.x));
        drawAngleArc(s.posB,-th1,0,.17*unitSize,`θ₁=${(th1*180/Math.PI).toFixed(0)}°`);
        drawAngleArc(s.anchorRight!,Math.PI,Math.PI+th2,.17*unitSize,`θ₂=${(th2*180/Math.PI).toFixed(0)}°`);
        addObstacle(s.posA.x,s.posA.y,20*mark,20*mark);
      }
    }

    // Velocity-space container panel
    if(layers.has('decomposition')){
      const boxTL=m.toScreen(L.cx-1.20*L.velR,L.velTop-.02*L.velR);
      const boxBR=m.toScreen(L.cx+1.20*L.velR,L.velBot+.04*L.velR);
      ctx.save();
      ctx.fillStyle=paper?'rgba(241,245,249,0.72)':'rgba(15,23,42,0.52)';
      ctx.strokeStyle=paper?'rgba(100,116,139,0.28)':'rgba(148,163,184,0.22)';
      ctx.lineWidth=1.2*mark;
      const rw=boxBR.x-boxTL.x,rh=boxBR.y-boxTL.y,rad=12*mark;
      ctx.beginPath();ctx.roundRect(boxTL.x,boxTL.y,rw,rh,rad);ctx.fill();ctx.stroke();
      ctx.restore();
      // Right-angle markers for each orthogonal decomposition
      for(const c of s.constraints){
        const idx=s.constraints.indexOf(c),y=L.cy+(s.constraints.length===1?0:(idx===0?1.18:-1.18)*L.velR);
        const o={x:L.cx,y},end=add(o,c.parallel,g.scale);
        const pLen=norm(c.parallel)*g.scale,qLen=norm(c.perpendicular)*g.scale;
        if(pLen>1e-4&&qLen>1e-4){
          const pu={x:c.parallel.x/norm(c.parallel),y:c.parallel.y/norm(c.parallel)};
          const qu={x:c.perpendicular.x/norm(c.perpendicular),y:c.perpendicular.y/norm(c.perpendicular)};
          const sq=Math.min(m.len(pLen)*.45,m.len(qLen)*.45,9*mark);
          if(sq>2.5){
            const sEnd=m.toScreen(end.x,end.y);
            const p1={x:sEnd.x-pu.x*sq,y:sEnd.y+pu.y*sq};
            const p2={x:p1.x+qu.x*sq,y:p1.y-qu.y*sq};
            const p3={x:sEnd.x+qu.x*sq,y:sEnd.y-qu.y*sq};
            ctx.save();ctx.strokeStyle=palette.guide;ctx.lineWidth=1.3*mark;
            ctx.beginPath();ctx.moveTo(p1.x,p1.y);ctx.lineTo(p2.x,p2.y);ctx.lineTo(p3.x,p3.y);ctx.stroke();ctx.restore();
          }
        }
      }
    }

    // Reserve the actual painted shaft and arrowhead before placing any
    // opaque label pills. Small segment boxes retain free space beside
    // diagonal vectors; a single large bounding box would waste it.
    // Physical ropes, rods and supports must remain continuous beneath
    // labels. Clip their obstacle sampling to the visible stage, so extreme
    // teacher zoom does not generate work for off-screen geometry.
    const reserveStructure=(a:Point,b:Point)=>{
      const pad=3*mark,dx=b.x-a.x,dy=b.y-a.y;
      if(![a.x,a.y,b.x,b.y].every(Number.isFinite))return;
      let lo=0,hi=1;
      for(const [v,d,min,max] of [[a.x,dx,-pad,vp.width+pad],[a.y,dy,-pad,vp.height+pad]] as const){
        if(Math.abs(d)<1e-12){if(v<min||v>max)return;continue;}
        const x=(min-v)/d,y=(max-v)/d;
        lo=Math.max(lo,Math.min(x,y));hi=Math.min(hi,Math.max(x,y));
        if(lo>hi)return;
      }
      const n=Math.max(1,Math.ceil((hi-lo)*Math.hypot(dx,dy)/(10*mark)));
      for(let k=0;k<n;k++){
        const f=lo+(hi-lo)*k/n,g=lo+(hi-lo)*(k+1)/n;
        obstacles.push({x:a.x+dx*(f+g)/2,y:a.y+dy*(f+g)/2,width:Math.abs(dx*(g-f))+2*pad,height:Math.abs(dy*(g-f))+2*pad});
      }
    };
    const reserveArrow=(a:Point,b:Point,lenPx:number)=>{
      const n=Math.max(1,Math.ceil(lenPx/Math.max(3,4*mark)));
      for(let k=0;k<=n;k++){
        const f=k/n;
        obstacles.push({x:a.x+(b.x-a.x)*f,y:a.y+(b.y-a.y)*f,width:6*mark,height:6*mark});
      }
      const angle=Math.atan2(b.y-a.y,b.x-a.x);
      const tip=Math.min(11*mark,lenPx*(paper?.48:.55)),spread=paper?.42:.48;
      const xs=[b.x,b.x-tip*Math.cos(angle-spread),b.x-tip*Math.cos(angle+spread)];
      const ys=[b.y,b.y-tip*Math.sin(angle-spread),b.y-tip*Math.sin(angle+spread)];
      const l=Math.min(...xs),r=Math.max(...xs),t=Math.min(...ys),bot=Math.max(...ys);
      obstacles.push({x:(l+r)/2,y:(t+bot)/2,width:r-l+4*mark,height:bot-t+4*mark});
    };
    const list=[...(layers.has('geometry')?g.structure:[]),...(layers.has('decomposition')?g.vectors:[])];
    for(const [i,{primitive:d,role}] of list.entries()){
      const color=palette[role];ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;
      ctx.lineWidth=(role==='structure'?2.6:role==='guide'?1.6:2.4)*mark;
      if(d.kind==='line'){
        const a=m.toScreen(d.x1,d.y1),b=m.toScreen(d.x2,d.y2);
        if(role==='structure')reserveStructure(a,b);
        ctx.setLineDash(d.dashed?[5*mark,5*mark]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
      }else if(d.kind==='arrow'){
        const a=m.toScreen(d.x1,d.y1),b=m.toScreen(d.x2,d.y2),lenPx=Math.hypot(b.x-a.x,b.y-a.y);
        if(lenPx>4){
          if(paper||lenPx>=6)reserveArrow(a,b,lenPx);
          if(paper){
            ctx.lineWidth=2.8*mark;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
            const ang=Math.atan2(b.y-a.y,b.x-a.x),tip=Math.min(11*mark,lenPx*.48);
            ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(ang-.42),b.y-tip*Math.sin(ang-.42));ctx.lineTo(b.x-tip*Math.cos(ang+.42),b.y-tip*Math.sin(ang+.42));ctx.closePath();ctx.fill();
          }else{
            drawGlowVectorArrow(ctx,a.x,a.y,b.x,b.y,color,3*mark,11*mark);
          }
        }
        if(d.label){
          const ang=Math.atan2(b.y-a.y,b.x-a.x);
          const side=role==='parallel'?-1:1;
          const offset=(role==='parallel'?18:16)*mark;
          labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+side*Math.sin(ang)*offset,y:(a.y+b.y)/2-side*Math.cos(ang)*offset,text:d.label,color,font:`bold ${boldPx}px system-ui, "Noto Sans CJK SC", sans-serif`,bgColor:pillBg});
        }
      }else if(d.kind==='circle'){
        if(!d.fill&&(s.mode==='rope-pull-boat'||s.mode==='dual-rope-pull')){
          drawPulley({x:d.cx,y:d.cy},d.r);
        }else{
          const q=m.toScreen(d.cx,d.cy),r=Math.max(3.5*mark,m.len(d.r));
          if(d.fill&&!paper){ctx.shadowColor=color;ctx.shadowBlur=8;}
          ctx.beginPath();ctx.arc(q.x,q.y,r,0,Math.PI*2);if(d.fill)ctx.fill();else ctx.stroke();
        }
      }else if(d.kind==='polyline'){
        const points=d.points.map(pt=>m.toScreen(pt.x,pt.y));
        if(role==='structure'||role==='object'){
          for(let j=1;j<points.length;j++){
            const a=points[j-1],b=points[j];if(a&&b)reserveStructure(a,b);
          }
          const a=points.at(-1),b=points[0];if(d.closed&&a&&b)reserveStructure(a,b);
        }
        ctx.beginPath();points.forEach((q,j)=>{if(j===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});if(d.closed)ctx.closePath();ctx.stroke();
      }else if(d.kind==='text'){
        const q=m.toScreen(d.x,d.y);
        // Give semantic velocity-space headings and numeric rows first
        // choice of their authored slots; vector labels can move around them.
        (d.x===L.cx?panelLabels:labels).push({id:'text-'+i,x:q.x,y:q.y,text:d.text,color,font:`600 ${fontPx}px system-ui, "Noto Sans CJK SC", sans-serif`,bgColor:pillBg});
      }
      ctx.restore();
    }
    resolveAndDrawLabels(ctx,[...panelLabels,...labels].filter(l=>l.x>=0&&l.x<=vp.width&&l.y>=0&&l.y<=vp.height).map(l=>({...l,height:Math.ceil(22*mark)})),vp.width,vp.height,obstacles);
  }
}),{fitConstrainedViewport,constrainedViewBounds});
export default mechConstrainedVelocityPlugin;
