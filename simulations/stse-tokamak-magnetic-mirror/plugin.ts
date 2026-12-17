import { fusionStoryDecks } from './storyDecks.js';
import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, type DiagramPrimitive, type LiveFormulaSpec, type ParamFieldSpec, type Viewport } from '@physforge/sim-sdk';
import { tokamakMirrorPresets } from './presets.js';
import {
  buildTokamakMirrorSegments,
  checkInvariants,
  computeMirrorLossConeDeg,
  computeObservables,
  createInitialState,
  stepTokamakMirror,
  traceTokamakMirrorLines,
  fusionParallelVelocity,
  fusionMinorRadius,
  fusionSurfaceWinding,
  TOKAMAK_MINOR_RADIUS_M,
  type TokamakMirrorParams,
  type TokamakMirrorState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<TokamakMirrorParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '磁约束位形',
    defaultValue: 'magnetic-mirror',
    options: [
      { value: 'magnetic-mirror', label: '3D 无散磁镜 / 磁瓶' },
      { value: 'tokamak', label: '托卡马克环形螺旋磁面' }
    ]
  },
  { key: 'b0Tesla', kind: 'number', label: '中心磁场 B₀', unit: 'T', defaultValue: 2.5, min: 0.5, max: 5.0, step: 0.2 },
  { key: 'mirrorLengthM', kind: 'number', label: '磁镜特征长度 L', unit: 'm', defaultValue: 1.2, min: 0.6, max: 2.4, step: 0.1 },
  { key: 'coilHalfSpanM', kind: 'number', label: '磁喉半跨距 z_c', unit: 'm', defaultValue: 1.5, min: 0.8, max: 2.5, step: 0.1 },
  { key: 'pitchAngleDeg', kind: 'number', label: '初速度与局部 B 夹角 θ₀', unit: '°', defaultValue: 52, min: 10, max: 85, step: 2 },
  { key: 'speed0', kind: 'number', label: '粒子速率 v₀', unit: 'm/s', defaultValue: 2.0, min: 0.5, max: 4.0, step: 0.2 },
  { key: 'qOverM', kind: 'number', label: '荷质比 q/m', unit: 'C/kg', defaultValue: 45, min: 10, max: 80, step: 5 },
  { key: 'majorRadiusM', kind: 'number', label: '托卡马克大半径 R₀', unit: 'm', defaultValue: 1.4, min: 1.0, max: 2.2, step: 0.1 },
  { key: 'safetyFactorQ', kind: 'number', label: '极向场参数 q*', description: '调节极向分量；有限磁面真实绕行比依赖小半径', defaultValue: 2.5, min: 1.2, max: 5.0, step: 0.2 }
];

/** Shared right-handed physical-to-display rotation. XY is the torus plane;
 * for a mirror the axial z direction is horizontal and depth is -x. */
export function fusionDisplayPoint(point: { x: number; y: number; z: number }, mode: TokamakMirrorParams['mode']) {
  return mode === 'tokamak' ? { x: point.x, y: point.y, z: point.z } : { x: point.z, y: point.y, z: -point.x };
}
type Point3={x:number;y:number;z:number};
/** Exact physical XYZ location of the t=0 particle used by a future Three.js
 * ray-picking host. This is a target oracle, not a fabricated 2D drag handle. */
export function fusionInitialParticleTarget(params: TokamakMirrorParams): Point3 {
  const position = createInitialState(params).position;
  return { x: position.x, y: position.y, z: position.z };
}
export function fusionGeometryKey(p:TokamakMirrorParams):string{
  return p.mode==='magnetic-mirror'?[p.mode,p.mirrorLengthM,p.coilHalfSpanM].join(':'):[p.mode,p.majorRadiusM,p.safetyFactorQ].join(':');
}
let cachedGeometry:{key:string;segments:ReturnType<typeof buildTokamakMirrorSegments>;lines:ReturnType<typeof traceTokamakMirrorLines>}|null=null;
export function fusionDisplayGeometry(p:TokamakMirrorParams){
  const key=fusionGeometryKey(p);
  if(!cachedGeometry||cachedGeometry.key!==key)cachedGeometry={key,segments:buildTokamakMirrorSegments(p),lines:traceTokamakMirrorLines(p)};
  return cachedGeometry;
}
export function fusionVelocityVectors(s:TokamakMirrorState,p:TokamakMirrorParams){
  const origin=fusionDisplayPoint(s.position,p.mode),v=fusionDisplayPoint(s.velocity,p.mode);
  const b=fusionDisplayPoint(s.bField,p.mode),bm=Math.max(1e-12,Math.hypot(b.x,b.y,b.z));
  const vp=fusionParallelVelocity(s.velocity,s.bField);
  const scale=Math.min(.27,.80/Math.max(1e-12,Math.hypot(v.x,v.y,v.z)));
  const add=(a:Point3,d:Point3,k:number)=>({x:a.x+k*d.x,y:a.y+k*d.y,z:a.z+k*d.z});
  const end=add(origin,v,scale),joint=add(origin,b,scale*vp/bm);
  return [{id:'v',a:origin,b:end},{id:'parallel',a:origin,b:joint},{id:'perpendicular',a:joint,b:end}] as const;
}
export function fusionStatus(s:TokamakMirrorState,p:TokamakMirrorParams):string{
  if(s.escapeEvent)return p.mode==='magnetic-mirror'?'首次穿过磁喉：'+s.escapeEvent.time.toFixed(3)+' s':'首次越过示意室壁：'+s.escapeEvent.time.toFixed(3)+' s';
  if(p.mode==='magnetic-mirror')return '真实反射 '+s.reflectionCount+' 次 · 尚未越过磁喉';
  return '尚未越过示意室壁 · 单粒子模型';
}
export function fusionEventPoints(s:TokamakMirrorState,p:TokamakMirrorParams){
  return [s.lastReflection,s.escapeEvent].flatMap(event=>event?.position&&event.position.z!==undefined?
    [{id:event.id,time:event.time,point:fusionDisplayPoint({x:event.position.x,y:event.position.y,z:event.position.z},p.mode)}]:[]);
}
export type FusionFramePoint=Point3;
export type FusionSafeRect={left:number;right:number;top:number;bottom:number};
export type FusionScreenBounds=FusionSafeRect & {visible:boolean};
/** Actual visible geometric samples in the same right-handed display space.
 * Include the chamber envelope, not only its coils. No synthetic particle path. */
let cachedFrameGeometry:{key:string;points:Point3[]}|null=null;
function fusionStaticFramePoints(p:TokamakMirrorParams,layers:ReadonlySet<string>):readonly Point3[]{
  const key=[fusionGeometryKey(p),layers.has('conductors'),layers.has('fieldLines3d')].join(':');
  if(cachedFrameGeometry?.key===key)return cachedFrameGeometry.points;
  const geometry=fusionDisplayGeometry(p),map=(v:Point3)=>fusionDisplayPoint(v,p.mode);
  const points:Point3[]=[];
  if(layers.has('conductors')){
    for(const seg of geometry.segments)points.push(map(seg.a),map(seg.b));
    if(p.mode==='tokamak')for(let i=0;i<48;i++)for(let j=0;j<12;j++){
      const phi=i*2*Math.PI/48,theta=j*2*Math.PI/12,R=p.majorRadiusM+TOKAMAK_MINOR_RADIUS_M*Math.cos(theta);
      points.push(map({x:R*Math.cos(phi),y:R*Math.sin(phi),z:TOKAMAK_MINOR_RADIUS_M*Math.sin(theta)}));
    }
  }
  if(layers.has('fieldLines3d'))for(const line of geometry.lines)for(const pt of line)points.push(map(pt));
  cachedFrameGeometry={key,points};
  return points;
}
export function fusionFramePoints(s:TokamakMirrorState,p:TokamakMirrorParams,layers:ReadonlySet<string>):Point3[]{
  const map=(v:Point3)=>fusionDisplayPoint(v,p.mode);
  const points:Point3[]=[...fusionStaticFramePoints(p,layers),map(s.position),...s.trail.map(map)];
  if(layers.has('velocityComponents'))for(const v of fusionVelocityVectors(s,p))points.push(v.a,v.b);
  if(layers.has('eventPins'))for(const v of fusionEventPoints(s,p))points.push(v.point);
  return points;
}
export function fusionSafeRect(width:number,height:number,presentation:boolean,scope=true):FusionSafeRect{
  const overlayScaleX=Math.max(1,width/1024),overlayScaleY=Math.max(1,height/900);
  const left=width<600&&!presentation?Math.min(18,width*.05):Math.min(65,width*.075);
  const rightReserve=width<600&&!presentation?Math.min(18,width*.05):
    Math.min((presentation?360:240)*overlayScaleX,width*.40);
  const bottomReserve=Math.min((presentation?158:scope?245:112)*overlayScaleY,height*.41);
  return {left,right:width-rightReserve,top:Math.min(presentation?100:38,height*.17),bottom:height-bottomReserve};
}
/** S01 title scales with classroom size. Keep E10's shared legacy fit unchanged. */
export function fusionLessonSafeRect(width:number,height:number,presentation:boolean,scope=true):FusionSafeRect{
  // The portrait S01 host docks formula, controls and title outside the canvas.
  // Keep the actual loss-cone card inside a dedicated bottom lane.
  if(presentation&&width<=500)return {left:12,right:width-12,top:12,bottom:Math.max(13,height-170)};
  const safe=fusionSafeRect(width,height,presentation,scope);
  return presentation?{...safe,top:Math.max(safe.top,Math.min(100*Math.max(1,height/900),height*.17))}:safe;
}
/** Reserve four actual HUD baselines above the lowest overlapping host dock. */
export function fusionHudBaseline(width:number,height:number,mark:number,obstacles:readonly {x:number;y:number;width:number;height:number}[]=[]):number{
  const step=Math.round(18*mark);
  let y=height-Math.max(112,step*7+6);
  // The HUD is left aligned. Only obstacles intersecting its own lane
  // and lower half can constrain the footer; the title is not a footer.
  for(const o of obstacles){
    const top=o.y-o.height/2,left=o.x-o.width/2,right=o.x+o.width/2;
    if(top>height*.5&&left<Math.min(width-8,300*mark)&&right>12*mark)
      y=Math.min(y,top-2*step-10*mark);
  }
  return Math.min(y,height-2*step-12*mark);
}
export function fusionScreenFits(b:FusionScreenBounds,safe:FusionSafeRect,margin=18):boolean{
  return b.visible&&b.left>=safe.left+margin&&b.right<=safe.right-margin&&b.top>=safe.top+margin&&b.bottom<=safe.bottom-margin;
}
export function fusionFlatScreenBounds(points:readonly Point3[],viewport:Viewport):FusionScreenBounds{
  const m=createWorldMapper(viewport);let left=Infinity,right=-Infinity,top=Infinity,bottom=-Infinity;
  for(const pt of points){const p=m.toScreen(pt.x,pt.y);left=Math.min(left,p.x);right=Math.max(right,p.x);top=Math.min(top,p.y);bottom=Math.max(bottom,p.y);}
  return {left,right,top,bottom,visible:[left,right,top,bottom].every(Number.isFinite)};
}
export function fitFusionFlatViewport(points:readonly Point3[],vp:Viewport,safe:FusionSafeRect):Viewport{
  let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
  for(const pt of points){minX=Math.min(minX,pt.x);maxX=Math.max(maxX,pt.x);minY=Math.min(minY,pt.y);maxY=Math.max(maxY,pt.y);}
  const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
  const base=Math.min(vp.width,vp.height)*.24;
  const ppm=Math.min(base*1.32,Math.max(1,safe.right-safe.left-56)/Math.max(1,maxX-minX+.20),Math.max(1,safe.bottom-safe.top-56)/Math.max(1,maxY-minY+.20));
  return {...vp,scale:ppm/base,offsetX:(safe.left+safe.right)/2-.45*vp.width-cx*ppm,offsetY:(safe.top+safe.bottom)/2-.5*vp.height+cy*ppm};
}
function fusionCanvasArrow(ctx:CanvasRenderingContext2D,a:{x:number;y:number},b:{x:number;y:number},color:string,strokeScale=1){
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);if(len<.5)return;
  const ux=dx/len,uy=dy/len,head=Math.min(10*strokeScale,len*.28);
  ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2.1*strokeScale;
  ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
  ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*ux+head*.45*uy,b.y-head*uy-head*.45*ux);
  ctx.lineTo(b.x-head*ux-head*.45*uy,b.y-head*uy+head*.45*ux);ctx.closePath();ctx.fill();
}
const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "mirror-ratio",
    "title": "磁镜比与逃逸角",
    "latex": "\\begin{aligned}R_m&=1+\\left(\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=coilHalfSpanM}{z_c}}}{\\htmlClass{pf-live-var}{\\htmlData{param=mirrorLengthM}{L}}}\\right)^2\\\\\\sin^2\\theta_c&=1/R_m\\end{aligned}",
    "bindings": [
      {
        "tokenKey": "coilHalfSpanM",
        "paramKey": "coilHalfSpanM",
        "label": "磁喉半跨距 z_c",
        "unit": "m",
        "min": 0.8,
        "max": 2.5,
        "step": 0.1,
        "precision": 2
      },
      {
        "tokenKey": "mirrorLengthM",
        "paramKey": "mirrorLengthM",
        "label": "磁镜特征长度 L",
        "unit": "m",
        "min": 0.6,
        "max": 2.4,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "mode": [
        "magnetic-mirror"
      ]
    }
  },
  {
    "id": "mirror-pitch",
    "title": "中心初始垂直速率",
    "latex": "v_\\perp=\\htmlClass{pf-live-var}{\\htmlData{param=speed0}{v_0}}\\sin \\htmlClass{pf-live-var}{\\htmlData{param=pitchAngleDeg}{\\theta_0}}",
    "bindings": [
      {
        "tokenKey": "speed0",
        "paramKey": "speed0",
        "label": "粒子速率 v₀",
        "unit": "m/s",
        "min": 0.5,
        "max": 4,
        "step": 0.2,
        "precision": 2
      },
      {
        "tokenKey": "pitchAngleDeg",
        "paramKey": "pitchAngleDeg",
        "label": "初速度投射角 θ",
        "unit": "°",
        "min": 10,
        "max": 85,
        "step": 2,
        "precision": 0
      }
    ],
    "when": {
      "mode": [
        "magnetic-mirror"
      ]
    }
  },
  {
    "id": "mirror-axial-field",
    "title": "轴线磁场模型 B_z(z)",
    "latex": "B_z(z)=\\htmlClass{pf-live-var}{\\htmlData{param=b0Tesla}{B_0}}\\left(1+\\frac{z^2}{\\htmlClass{pf-live-var}{\\htmlData{param=mirrorLengthM}{L}}^2}\\right)",
    "bindings": [
      {
        "tokenKey": "b0Tesla",
        "paramKey": "b0Tesla",
        "label": "中心磁场 B₀",
        "unit": "T",
        "min": 0.5,
        "max": 5,
        "step": 0.2,
        "precision": 2
      },
      {
        "tokenKey": "mirrorLengthM",
        "paramKey": "mirrorLengthM",
        "label": "磁镜特征长度 L",
        "unit": "m",
        "min": 0.6,
        "max": 2.4,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "mode": [
        "magnetic-mirror"
      ]
    }
  },
  {
    "id": "tokamak-toroidal-field",
    "title": "托卡马克环向磁场分量（R 为柱坐标半径）",
    "latex": "B_\\phi=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=b0Tesla}{B_0}}\\htmlClass{pf-live-var}{\\htmlData{param=majorRadiusM}{R_0}}}{R}",
    "bindings": [
      {
        "tokenKey": "b0Tesla",
        "paramKey": "b0Tesla",
        "label": "中心磁场 B₀",
        "unit": "T",
        "min": 0.5,
        "max": 5,
        "step": 0.2,
        "precision": 2
      },
      {
        "tokenKey": "majorRadiusM",
        "paramKey": "majorRadiusM",
        "label": "托卡马克大半径 R₀",
        "unit": "m",
        "min": 1,
        "max": 2.2,
        "step": 0.1,
        "precision": 2
      }
    ],
    "when": {
      "mode": [
        "tokamak"
      ]
    }
  }
];

export const stseTokamakMagneticMirrorPlugin = Object.assign(defineSimulationPlugin<TokamakMirrorParams, TokamakMirrorState>({
  meta: {
    id: 'stse-tokamak-magnetic-mirror',
    title: '托卡马克环形磁场与磁镜/磁瓶 (S01)',
    textbookRef: '人教版 选择性必修二 第一章 · 现代核聚变磁约束 STSE',
    curriculumTags: ['物理观念', '科学思维', '科学态度与责任'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  renderMode: 'three3d',
  paramSchema,
  getParamFields: (params) => paramSchema.filter(({ key }) =>
    params.mode === 'tokamak'
      ? key !== 'mirrorLengthM' && key !== 'coilHalfSpanM'
      : key !== 'majorRadiusM' && key !== 'safetyFactorQ'),
  // The disconnected 2D classroom view offers only the local initial
  // particle direction. Field, geometry and instrument parameters are not
  // touched here; the host locks this owner outside the initial view.
  getDirectScalarGroups:params=>{
    if(params.mode!=='magnetic-mirror'||!Number.isFinite(params.pitchAngleDeg)||!Number.isFinite(params.speed0))return [];
    const initial=createInitialState(params),point=fusionDisplayPoint(initial.position,params.mode);
    if(!Number.isFinite(point.x)||!Number.isFinite(point.y))return [];
    return [{id:'mirror-classroom-angle',label:'初始粒子 · 方向',keys:['pitchAngleDeg'],
      position:{x:point.x,y:point.y},requiredLayer:'velocityComponents'}];
  },
  presets: tokamakMirrorPresets,
  defaultView:{scale:(p,size)=>{
    const w=p.mode==='tokamak'?2*(p.majorRadiusM+TOKAMAK_MINOR_RADIUS_M):2.2*p.coilHalfSpanM;
    const h=p.mode==='tokamak'?w:1.6;
    return Math.min(1.32,.68*size.width/(w*Math.min(size.width,size.height)*.24),.66*size.height/(h*Math.min(size.width,size.height)*.24));
  },offsetRatioX:-.025},
  engine: {
    createInitialState,
    step: stepTokamakMirror,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'conductors', label: '3D 线圈 / 真空室骨架', defaultVisible: true },
    { id: 'fieldLines3d', label: '3D 空间磁感线', defaultVisible: true },
    { id:'velocityComponents',label:'速度及平行/垂直分量',defaultVisible:true },
    { id:'eventPins',label:'真实反射与越界点',defaultVisible:true }
  ],
  telemetryChannels: [
    { key: 'z', label: '轴向位置 z', unit: 'm', color: '#38bdf8' },
    { key: 'bMagT', label: '所在处磁感应强度 |B|', unit: 'T', color: '#fbbf24' },
    { key: 'muCurrent', label: '单位质量磁矩 μ/m', unit: 'J/(kg·T)', color: '#4ade80' },
    { key: 'maxMuRelDev', label: 'μ 最大相对波动', unit: '', color: '#f472b6' },
    { key:'vParallel',label:'v∥',unit:'m/s',color:'#38bdf8' },
    { key:'vPerp',label:'v⊥',unit:'m/s',color:'#f472b6' },
    { key:'minorRadiusM',label:'磁面小半径 ρ',unit:'m',color:'#4ade80' }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'stse-tokamak-magnetic-mirror',
      title: '托卡马克与磁镜三维磁约束',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<TokamakMirrorParams>
  },
  exportDiagramIR:(state,params)=>{
    const geometry=fusionDisplayGeometry(params),project=(p:Point3)=>fusionDisplayPoint(p,params.mode);
    const points:Point3[]=[];
    const primitives:DiagramPrimitive[]=[];
    const annotations:{point:Point3;text:string}[]=[];
    for(const seg of geometry.segments){const a=project(seg.a),b=project(seg.b);points.push(a,b);primitives.push({kind:'line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,strokeWidth:1.2});}
    for(const line of geometry.lines){
      const p=line.map(project);points.push(...p);primitives.push({kind:'polyline',points:p,dashed:true});
    }
    const track=state.trail.map(project),particle=project(state.position);points.push(...track,particle);
    if(track.length>1)primitives.push({kind:'trajectory',points:track,strokeWidth:1.8});
    primitives.push({kind:'circle',cx:particle.x,cy:particle.y,r:.045,fill:true});
    for(const vector of fusionVelocityVectors(state,params)){
      points.push(vector.a,vector.b);
      if(Math.hypot(vector.b.x-vector.a.x,vector.b.y-vector.a.y)>1e-8){
        primitives.push({kind:'arrow',x1:vector.a.x,y1:vector.a.y,x2:vector.b.x,y2:vector.b.y});
        annotations.push({point:{x:(vector.a.x+vector.b.x)/2,y:(vector.a.y+vector.b.y)/2,z:0},text:vector.id==='v'?'v':vector.id==='parallel'?'v∥':'v⊥'});
      }
    }
    for(const ev of fusionEventPoints(state,params)){
      points.push(ev.point);primitives.push({kind:'circle',cx:ev.point.x,cy:ev.point.y,r:.065});
      annotations.push({point:ev.point,text:ev.id==='fusion-escape'?'首次越界':'反射点'});
    }
    const minX=Math.min(-1,...points.map(p=>p.x)),maxX=Math.max(1,...points.map(p=>p.x)),
      minY=Math.min(-.8,...points.map(p=>p.y)),maxY=Math.max(.8,...points.map(p=>p.y));
    const scale=Math.min(1000/(maxX-minX+.2),480/(maxY-minY+.2));
    const cx=(minX+maxX)/2,cy=(minY+maxY)/2;
    const world=(x:number,y:number)=>({x:cx+(x-600)/scale,y:cy+(395-y)/scale});
    const label=(y:number,text:string,fontSize=22)=>primitives.push({kind:'text',...world(600,y),text,align:'middle',svgFontSize:fontSize});
    // Explicit >=18px labels avoid the renderer's fixed 13px arrow captions.
    // Keep every actual arrow and event coordinate unchanged. Leaders only
    // indicate the mark's identity, not any additional physical vector.
    const occupied:{l:number;r:number;t:number;b:number}[]=[];
    for(const a of annotations){
      const ax=600+(a.point.x-cx)*scale,ay=395-(a.point.y-cy)*scale;
      const w=Math.max(30,[...a.text].length*19),h=22;
      const candidates=[[24,-32],[-24-w,-32],[24,42],[-24-w,42],[24,-64],[-24-w,64],[44,75],[-44-w,-75]];
      let chosen:{x:number;y:number;box:{l:number;r:number;t:number;b:number}}|undefined;
      for(const [dx,dy] of candidates){
        const x=ax+dx!,y=ay+dy!,box={l:x-3,r:x+w+3,t:y-h,b:y+5};
        if(box.l<36||box.r>1164||box.t<145||box.b>650||occupied.some(o=>box.l<o.r&&box.r>o.l&&box.t<o.b&&box.b>o.t))continue;
        chosen={x,y,box};break;
      }
      if(!chosen){
        const x=1020,y=170+occupied.length*35;
        chosen={x,y,box:{l:x-3,r:x+w+3,t:y-h,b:y+5}};
      }
      occupied.push(chosen.box);
      const t=world(chosen.x,chosen.y);
      const leader=world(chosen.x+(chosen.x<ax?w:0),chosen.y-7);
      primitives.push({kind:'line',x1:a.point.x,y1:a.point.y,x2:leader.x,y2:leader.y,strokeWidth:.7});
      primitives.push({kind:'text',...t,text:a.text,align:'start',svgFontSize:18});
    }
    const obs=computeObservables(state,params);
    label(55,params.mode==='magnetic-mirror'?'磁镜：轴向投影':'托卡马克：XY 投影',30);
    label(93,'线圈及室壁为位形示意 · 虚线为磁感线 · 实心点为粒子',22);
    label(130,'速度箭头为投影分量，不代表磁场方向',20);
    label(686,'t = '+state.t.toFixed(3)+' s    |B| = '+obs.bMagT!.toFixed(3)+' T    θ₀ = '+params.pitchAngleDeg+'°');
    label(724,'v∥ = '+obs.vParallel!.toFixed(3)+' m/s    v⊥ = '+obs.vPerp!.toFixed(3)+' m/s');
    label(762,'μ/m = '+obs.muCurrent!.toExponential(3)+' J/(kg·T)    最大相对波动 = '+(100*obs.maxMuRelDev!).toFixed(3)+'%');
    label(800,fusionStatus(state,params)+(state.lastReflection?' · 最近反射 '+state.lastReflection.time.toFixed(3)+' s':''),20);
    label(838,'单粒子磁约束模型；不代表真实等离子体或稳态聚变',20);
    const tl=world(28,28),br=world(1172,872);
    return {width:1200,height:900,viewBox:{minX:tl.x,maxX:br.x,minY:br.y,maxY:tl.y},title:'S01 磁镜/托卡马克真实二维投影',primitives};
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    const m = createWorldMapper(viewport);
    const mark = classroomMarkScale(viewport.width, viewport.height);
    const strokeScale = Math.max(1, mark * 0.85);
    const hudPx = Math.round(12 * mark);
    const hudStep = Math.round(18 * mark);
    const proj=(p:Point3)=>{const v=fusionDisplayPoint(p,params.mode);return m.toScreen(v.x,v.y);};
    const paper=viewport.theme==='projector',geometry=fusionDisplayGeometry(params);
    const copper=paper?'#92400e':'#f6b66d',field=paper?'#0369a1':'#75e5f1';
    const colors=[paper?'#92400e':'#ffcf78',paper?'#0369a1':'#38bdf8',paper?'#9d174d':'#f472b6'];
    ctx.save();ctx.lineJoin='round';ctx.lineCap='round';
    if (activeLayers.has('conductors')) {
      ctx.strokeStyle=copper;ctx.lineWidth=(paper?2:3.4)*strokeScale;
      if(!paper){ctx.shadowColor='#df8d53';ctx.shadowBlur=5;}
      ctx.beginPath();
      for (const seg of geometry.segments) {
        const a = proj(seg.a);
        const b = proj(seg.b);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();ctx.shadowBlur=0;
    }
    if (activeLayers.has('fieldLines3d')) {
      ctx.strokeStyle=field;ctx.lineWidth=1.45*strokeScale;ctx.globalAlpha=.72;
      if(!paper){ctx.shadowColor='#38bdf8';ctx.shadowBlur=4;}
      for (const line of geometry.lines) {
        if (line.length < 2) continue;
        ctx.beginPath();
        line.forEach((p, idx) => {
          const pt = proj(p);
          if (idx === 0) ctx.moveTo(pt.x, pt.y);
          else ctx.lineTo(pt.x, pt.y);
        });
        ctx.stroke();
        const j=Math.floor(line.length*.62);
        fusionCanvasArrow(ctx,proj(line[j-2]!),proj(line[j]!),field,strokeScale);
      }
      ctx.shadowBlur=0;ctx.globalAlpha=1;
    }
    if(state.trail.length>1){
      ctx.strokeStyle=paper?'#166534':'#ffcb75';ctx.lineWidth=2.6*strokeScale;
      if(!paper){ctx.shadowColor='#ffad45';ctx.shadowBlur=7;}
      ctx.beginPath();
      state.trail.forEach((p, idx) => {
        const pt = proj(p);
        if (idx === 0) ctx.moveTo(pt.x, pt.y);
        else ctx.lineTo(pt.x, pt.y);
      });
      ctx.stroke();ctx.shadowBlur=0;
    }
    const sp = proj(state.position);
    ctx.fillStyle=state.escaped?(paper?'#b91c1c':'#fb7185'):(paper?'#92400e':'#fff0bd');
    if(!paper){ctx.shadowColor=state.escaped?'#fb7185':'#fbbf24';ctx.shadowBlur=10;}
    ctx.beginPath();ctx.arc(sp.x,sp.y,Math.max(3.5*mark,m.len(.028)),0,Math.PI*2);ctx.fill();ctx.shadowBlur=0;
    if(activeLayers.has('velocityComponents'))fusionVelocityVectors(state,params).forEach((v,i)=>fusionCanvasArrow(ctx,m.toScreen(v.a.x,v.a.y),m.toScreen(v.b.x,v.b.y),colors[i]!,strokeScale));
    if(activeLayers.has('eventPins'))for(const ev of fusionEventPoints(state,params)){
      const q=m.toScreen(ev.point.x,ev.point.y);
      ctx.strokeStyle=ev.id==='fusion-escape'?(paper?'#b91c1c':'#fb7185'):(paper?'#166534':'#4ade80');ctx.lineWidth=2.3*strokeScale;
      ctx.beginPath();ctx.arc(q.x,q.y,7*mark,0,Math.PI*2);ctx.stroke();
    }

    const radiusGuideEnd = params.mode === 'magnetic-mirror'
      ? { x: params.coilHalfSpanM, y: 0 }
      : { x: params.majorRadiusM, y: 0 };
    const radiusGuideStart = m.toScreen(0, 0);
    const radiusGuide = m.toScreen(radiusGuideEnd.x, radiusGuideEnd.y);
    ctx.strokeStyle = 'rgba(245,158,11,0.5)';
    ctx.lineWidth = 1.2 * strokeScale;
    ctx.setLineDash([3 * strokeScale, 3 * strokeScale]);
    ctx.beginPath();
    ctx.moveTo(radiusGuideStart.x, radiusGuideStart.y);
    ctx.lineTo(radiusGuide.x, radiusGuide.y);
    ctx.stroke();
    ctx.setLineDash([]);

    // HUD is a screen-space readout away from title, formula card and scene.
    ctx.fillStyle=paper?'#334155':'#cbd5e1';ctx.font=`600 ${hudPx}px system-ui,sans-serif`;ctx.textAlign='left';
    const leftX=Math.round(12*mark);
    // Keep passive readouts clear of the left-hand owner in a short file
    // view. No change to the physical viewpoint or represented quantity.
    const y=params.mode==='magnetic-mirror'&&viewport.width>=580&&viewport.height>=172&&viewport.height<=282
      ?Math.max(36,Math.round(viewport.height/2)-70)
      :fusionHudBaseline(viewport.width,viewport.height,mark,viewport.hostLabelObstacles);
    ctx.fillText(params.mode==='magnetic-mirror'?'轴向 z · 线圈为位形示意':'XY 投影 · 非真实等离子体模拟',leftX,y);
    ctx.fillText(fusionStatus(state,params),leftX,y+hudStep);
    ctx.fillText(params.mode==='magnetic-mirror'?'θ₀='+params.pitchAngleDeg+'° · θc≈'+computeMirrorLossConeDeg(params).toFixed(1)+'°':'q*='+params.safetyFactorQ.toFixed(2)+' · ρ='+fusionMinorRadius(state.position,params).toFixed(3)+' m',leftX,y+hudStep*2);
    if(activeLayers.has('velocityComponents')){
      ctx.fillStyle=colors[0]!;ctx.fillText('v',leftX,y-hudStep);
      ctx.fillStyle=colors[1]!;ctx.fillText('v∥',leftX+Math.round(26*mark),y-hudStep);
      ctx.fillStyle=colors[2]!;ctx.fillText('v⊥',leftX+Math.round(60*mark),y-hudStep);
      ctx.fillStyle=paper?'#334155':'#cbd5e1';ctx.fillText('速度分解',leftX+Math.round(93*mark),y-hudStep);
    }
    ctx.restore();
  },
  getControlHandles: (_state, params) => [
    params.mode === 'magnetic-mirror'
      ? {
          id: 'mirror-coil-span',
          label: `z_c=${params.coilHalfSpanM.toFixed(1)} m`,
          position: { x: params.coilHalfSpanM, y: 0 },
          origin: { x: 0, y: 0 },
          hitSegment: { from: { x: 0, y: 0 }, to: { x: params.coilHalfSpanM, y: 0 } },
          handleKind: 'point' as const,
          color: '#f59e0b',
          onDrag: (world: { x: number; y: number }) => {
            const span = Math.max(0.8, Math.min(2.5, Math.round((Math.abs(world.x)) * 10) / 10));
            return { coilHalfSpanM: Number(span.toFixed(1)) };
          }
        }
      : {
          id: 'tokamak-major-radius',
          label: `R₀=${params.majorRadiusM.toFixed(1)} m`,
          position: { x: params.majorRadiusM, y: 0 },
          origin: { x: 0, y: 0 },
          hitSegment: { from: { x: 0, y: 0 }, to: { x: params.majorRadiusM, y: 0 } },
          handleKind: 'radius' as const,
          color: '#f59e0b',
          onDrag: (world: { x: number; y: number }) => {
            const radius = Math.max(1, Math.min(2.2, Math.round((Math.hypot(world.x, world.y)) * 10) / 10));
            return { majorRadiusM: Number(radius.toFixed(1)) };
          }
        }
  ],
  getForceVectors: (state, params) => {
    const velocity = state.velocity;
    const magnetic = state.bField;
    const ax = velocity.y * magnetic.z - velocity.z * magnetic.y;
    const ay = velocity.z * magnetic.x - velocity.x * magnetic.z;
    const az = velocity.x * magnetic.y - velocity.y * magnetic.x;
    const a = fusionDisplayPoint({ x: ax * params.qOverM, y: ay * params.qOverM, z: az * params.qOverM }, params.mode);
    return [{
      id: 'fusion-lorentz-acceleration',
      label: 'a洛 = (q/m)v×B',
      origin: fusionDisplayPoint(state.position, params.mode),
      force: { x: a.x, y: a.y },
      color: '#38bdf8',
      category: 'magnetic',
      unit: 'm/s²'
    }];
  },
  referenceFrames: [{
    id: 'confined-particle',
    label: '约束带电粒子随动参考系',
    getOrigin: (state, params) => fusionDisplayPoint(state.position, params.mode),
    getVelocity: (state, params) => fusionDisplayPoint(state.velocity, params.mode)
  }],
  formatFormulas: (state, params) => {
    const b = Math.hypot(state.bField.x, state.bField.y, state.bField.z);
    const speed = Math.hypot(state.velocity.x, state.velocity.y, state.velocity.z);
    if(params.mode==='tokamak'){
      const rho=fusionMinorRadius(state.position,params);
      return [{id:'tokamak-field',label:'环向场与单粒子状态',latex:'B_\\phi=B_0R_0/R',
        substitutedLatex:`\\begin{aligned}|B|&=${b.toFixed(3)}\\text{ T}\\\\v&=${speed.toFixed(3)}\\text{ m/s}\\\\\\rho&=${rho.toFixed(3)}\\text{ m}\\\\q_{\\rm surf}(\\rho_0)&=${fusionSurfaceWinding(params,.28).toFixed(3)}\\end{aligned}`}];
    }
    return [{
      id: 'magnetic-mirror-mu', label: '轴线磁镜与绝热近似',
      latex: '\\begin{aligned}R_m&=1+(z_c/L)^2\\\\\\sin\\theta_c&=1/\\sqrt{R_m}\\end{aligned}',
      substitutedLatex: `\\begin{aligned}\\theta_c&=${computeMirrorLossConeDeg(params).toFixed(2)}^\\circ,\\quad N_{\\rm ref}=${state.reflectionCount}\\\\z&=${state.position.z.toFixed(3)}\\,\\mathrm{m},\\quad\\varepsilon_\\mu=${(state.maxMuRelDev * 100).toFixed(2)}\\%\\end{aligned}`
    }];
  }
}), { fusionFramePoints,fusionSafeRect,fusionLessonSafeRect,fusionScreenFits,fusionFlatScreenBounds,fitFusionFlatViewport,storyDecks: fusionStoryDecks, liveFormulas, spatial3D: { flattenPlane: 'xy' as const, defaultVisibleHeight: 5.2, sceneDepthRadius: 7, default3DAzimuthRad: 0.5, default3DPolarRad: 1.05 } });

export default stseTokamakMagneticMirrorPlugin;
