import { createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type DiagramPrimitive, type DirectScalarGroup, type ParamFieldSpec, type TelemetryChannelSpec, type Viewport } from '@physforge/sim-sdk';
import { eddyVortexPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  evalVortexField,
  dampingOverlap,
  stepEddyVortex,
  type EddyVortexParams,
  type EddyVortexState
} from './engine.js';

const INITIAL_MAGNETIC_STEP_T = .1;
const INITIAL_ORBIT_RADIUS_STEP_M = .05;

const paramSchema: readonly ParamFieldSpec<EddyVortexParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '实验场景',
    defaultValue: 'betatron-vortex',
    options: [
      { value: 'betatron-vortex', label: '柱对称涡旋电场与带电粒子' },
      { value: 'eddy-damping-compare', label: '整块 vs 开槽铜板阻尼摆对比' }
    ]
  },
  { key: 'cylinderRadiusR', kind: 'number', label: '圆柱磁场半径 R', unit: 'm', min: 0.4, max: 1.8, step: 0.1, defaultValue: 1.2 },
  { key: 'bDotRate', kind: 'number', label: '磁感应强度变化率 dB/dt', unit: 'T/s', min: -3, max: 3, step: 0.1, defaultValue: 1.5 },
  { key: 'bField0', kind: 'number', label: '初始有向磁场 B₀', unit: 'T', min: -3, max: 3, step: INITIAL_MAGNETIC_STEP_T, defaultValue: 1.0 },
  { key: 'particleChargeRatio', kind: 'number', label: '示教有向荷质比 q/m', unit: 'C/kg', min: -4, max: 4, step: 0.2, defaultValue: 1.6 },
  { key: 'particleInitRadius', kind: 'number', label: '初始轨道半径 r₀', unit: 'm', min: 0.3, max: 1.8, step: INITIAL_ORBIT_RADIUS_STEP_M, defaultValue: 0.9 },
  { key: 'pendulumLengthL', kind: 'number', label: '铜板摆长 L', unit: 'm', min: 0.5, max: 1.6, step: 0.1, defaultValue: 1.0 },
  { key: 'solidDampingGamma', kind: 'number', label: '整块铜板涡流阻尼系数', unit: 's⁻¹', min: 0, max: 4, step: 0.2, defaultValue: 2.2 },
  { key: 'slottedDampingGamma', kind: 'number', label: '开槽铜板等效阻尼系数', unit: 's⁻¹', min: 0, max: 0.5, step: 0.02, defaultValue: 0.06 },
  { key: 'initialAngleDeg', kind: 'number', label: '双摆初始释放角 θ₀', unit: '°', min: -60, max: 60, step: 5, defaultValue: 35 }
];


const channels:readonly TelemetryChannelSpec[]=[
  {key:'bCurrent',label:'柱内有向 B(t)',unit:'T',color:'#38bdf8'},
  {key:'eVortexMag',label:'所在处 |E|',unit:'V/m',color:'#fbbf24'},
  {key:'bLocal',label:'所在处 Bz',unit:'T',color:'#60a5fa'},
  {key:'Ex',label:'感生 Eₓ',unit:'V/m',color:'#f472b6'},
  {key:'Ey',label:'感生 Eᵧ',unit:'V/m',color:'#a78bfa'},
  {key:'particleSpeed',label:'试探粒子速率',unit:'m/s',color:'#4ade80'},
  {key:'particleRadius',label:'距磁区轴线 r',unit:'m',color:'#fb923c'},
  {key:'specificKineticEnergy',label:'单位质量动能',unit:'J/kg',color:'#38bdf8'},
  {key:'specificElectricWork',label:'单位质量感生电功',unit:'J/kg',color:'#fbbf24'},
  {key:'solidAngleDeg',label:'整块板有向摆角',unit:'°',color:'#fb7185'},
  {key:'slottedAngleDeg',label:'开槽板有向摆角',unit:'°',color:'#4ade80'},
  {key:'solidOmega',label:'整块板有向角速度',unit:'rad/s',color:'#fb7185'},
  {key:'slottedOmega',label:'开槽板有向角速度',unit:'rad/s',color:'#4ade80'},
  {key:'solidEnergySpecific',label:'整块板单位质量机械能',unit:'J/kg',color:'#fb7185'},
  {key:'slottedEnergySpecific',label:'开槽板单位质量机械能',unit:'J/kg',color:'#4ade80'},
  {key:'solidHeatSpecific',label:'整块板单位质量耗散热',unit:'J/kg',color:'#fbbf24'},
  {key:'slottedHeatSpecific',label:'开槽板单位质量耗散热',unit:'J/kg',color:'#38bdf8'}
];
/** Screen-space classroom ink. Compact views are unchanged; DPR never sets the scale. */
export function eddyTeachingMark(width:number,height:number):number{
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return 1;
  return Math.max(1,Math.min(3.2,width/1200,height/680));
}
export interface EddySafeRect{left:number;right:number;top:number;bottom:number}
const rFor=(p:EddyVortexParams)=>Math.max(.2,p.cylinderRadiusR);
const lFor=(p:EddyVortexParams)=>Math.max(.4,p.pendulumLengthL);
const bob=(side:number,th:number,L:number)=>({x:side*1.4*L+L*Math.sin(th),y:.5*L-L*Math.cos(th)});
function snapEddyInput(raw:number,min:number,max:number,step:number):number|undefined{
  if(![raw,min,max,step].every(Number.isFinite)||step<=0||min>max)return undefined;
  const bounded=Math.max(min,Math.min(max,raw)),decimals=(String(step).split('.')[1]??'').length;
  return Number((min+Math.round((bounded-min)/step)*step).toFixed(decimals));
}
/** Physical/history inputs may only change on the unadvanced scene. */
function isDirectInitialEddyState(s:EddyVortexState):boolean{
  return Number.isFinite(s.t)&&s.t===0&&s.events.length===0;
}
function plateScalarAnchor(side:number,th:number,L:number,v?:Pick<Viewport,'width'|'height'>){
  const q=eddyDisplayBob(side,th,L,v);
  // The painted board spans ±0.22L horizontally and ±0.15L vertically.
  return {x:q.x+.15*L,y:q.y-.09*L};
}
// Diagram-only placement: preserve both physical pendulum lengths and angles.
export function eddyPortrait(v?:Pick<Viewport,'width'|'height'>){return !!v&&v.width<=500&&v.height>=1.25*v.width;}
// Keep the two apparatus columns legible on a short, narrow Canvas (e.g. 370x334
// standalone). Move only paired caption anchors outwards as much as necessary;
// the two pivots, physical geometry, typography and vertical lanes stay fixed.
export function eddyCompactCaptionPair(width:number,left:{x:number,l:number,r:number},right:{x:number,l:number,r:number}):[number,number]{
  const original:[number,number]=[left.x,right.x],inset=4,gap=4;
  if(![width,left.x,left.l,left.r,right.x,right.l,right.r].every(Number.isFinite)||left.x<0||right.x>width||right.x<left.x)return original;
  const separation=left.r+right.l+gap;
  if(right.x-left.x>=separation)return original;
  const min=Math.max(inset+left.l,right.x-separation),max=Math.min(width-inset-right.r-separation,left.x);
  if(min>max)return original; // Insufficient space: retain anchors; the real visual gate must report a HOLD.
  const x=Math.max(min,Math.min(max,(left.x+right.x-separation)/2));
  return [x,x+separation];
}
export function eddyPivot(side:number,L:number,v?:Pick<Viewport,'width'|'height'>){
  return eddyPortrait(v)?{x:0,y:(side<0?1.75:-.95)*L}:{x:side*1.4*L,y:.5*L};
}
export function eddyDisplayBob(side:number,th:number,L:number,v?:Pick<Viewport,'width'|'height'>){
  const q=eddyPivot(side,L,v);return {x:q.x+L*Math.sin(th),y:q.y-L*Math.cos(th)};
}
// A constant-B orbit can use the actual cylinder envelope only when the
// complete Larmor circle is strictly inside it. Neutral, grazing, escaping,
// ramped and prior-outside trajectories retain the original broad envelope.
export function eddyConfinedStaticMagneticOrbit(s:EddyVortexState,p:EddyVortexParams){
  if(p.mode!=='betatron-vortex'||p.bDotRate!==0||!s.particleInCore||s.boundaryAmbiguous)return false;
  const R=rFor(p),w=p.particleChargeRatio*p.bField0;
  if(!Number.isFinite(w)||Math.abs(w)<1e-12)return false;
  const rho=Math.hypot(s.vx,s.vy)/Math.abs(w),cx=s.px+s.vy/w,cy=s.py-s.vx/w;
  return Math.hypot(cx,cy)+rho<R-1e-8*Math.max(1,R)&&
    s.trail.every(q=>Math.hypot(q.x,q.y)<=R);
}
function confinedReadoutMargins(v:Pick<Viewport,'width'|'height'>){
  const mark=eddyTeachingMark(v.width,v.height);
  return {top:30*mark+4,bottom:54*mark+4};
}
export function eddyDiagramBounds(s:EddyVortexState,p:EddyVortexParams,v?:Pick<Viewport,'width'|'height'>){
  if(p.mode==='eddy-damping-compare'){
    const L=lFor(p);return eddyPortrait(v)?{minX:-1.25*L,maxX:1.25*L,minY:-2.72*L,maxY:2.46*L}:{minX:-2.8*L,maxX:2.8*L,minY:-.93*L,maxY:1.1*L};
  }
  const R=rFor(p),r=Math.hypot(s.px,s.py),follow=r>4*R;
  // The optional viewport distinguishes Canvas framing from the historical SVG IR.
  if(v&&eddyConfinedStaticMagneticOrbit(s,p))return {minX:-R,maxX:R,minY:-R,maxY:R};
  if(follow)return {minX:s.px-1.45*R,maxX:s.px+1.45*R,minY:s.py-1.45*R,maxY:s.py+1.45*R};
  return {minX:Math.min(-1.98*R,s.px-.35*R),maxX:Math.max(1.98*R,s.px+.35*R),minY:Math.min(-2.65*R,s.py-1.20*R),maxY:Math.max(1.98*R,s.py+.35*R)};
}
export function fitEddyViewport(s:EddyVortexState,p:EddyVortexParams,v:Viewport,safe:EddySafeRect):Viewport|null{
  const b=eddyDiagramBounds(s,p,v),w=safe.right-safe.left,h=safe.bottom-safe.top;
  if(w<140||h<120)return null;
  const confined=eddyConfinedStaticMagneticOrbit(s,p),margins=confined?confinedReadoutMargins(v):{top:35,bottom:35};
  const ppm=Math.min((w-(v.width<=500?52:86))/(b.maxX-b.minX),(h-margins.top-margins.bottom)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom+margins.top-margins.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}
export function eddyBoundsFit(s:EddyVortexState,p:EddyVortexParams,v:Viewport,safe:EddySafeRect){
  const b=eddyDiagramBounds(s,p,v),m=createWorldMapper(v);
  const confined=eddyConfinedStaticMagneticOrbit(s,p),margins=confined?confinedReadoutMargins(v):{top:22,bottom:22};
  return m.toX(b.minX)>=safe.left+22&&m.toX(b.maxX)<=safe.right-22&&m.toY(b.maxY)>=safe.top+margins.top-2&&m.toY(b.minY)<=safe.bottom-margins.bottom+2;
}
function initialView(p:EddyVortexParams,v:{width:number;height:number}){
  const full={...v,dpr:1,scale:1,offsetX:0,offsetY:0},s=createInitialState(p);
  // Generated Story uses the default camera; reserve the existing title
  // rail conservatively before the measured direct-view lane takes over.
  const top=eddyConfinedStaticMagneticOrbit(s,p)?Math.max(25,.13*v.height):25;
  const q=fitEddyViewport(s,p,full,{left:30,right:v.width-30,top,bottom:v.height-25})??full;
  return {scale:q.scale,offsetRatioX:q.offsetX/v.width,offsetRatioY:q.offsetY/v.height};
}

export const emEddyVortexFieldPlugin=Object.assign(defineSimulationPlugin<EddyVortexParams,EddyVortexState>({
  meta:{id:'em-eddy-vortex-field',title:'感生涡旋电场与电磁阻尼对比 (E06)',textbookRef:'人教版 选择性必修二 第二章 第4节',
    curriculumTags:['物理观念','科学思维','科学探究'],difficulty:'压轴专题',version:'2.0.0'},
  defaultView:{minScale:.0001,scale:(p,v)=>initialView(p,v).scale,offsetRatioX:(p,v)=>initialView(p,v).offsetRatioX,offsetRatioY:(p,v)=>initialView(p,v).offsetRatioY},
  paramSchema,presets:eddyVortexPresets,
  getParamFields:p=>{
    const keys=p.mode==='betatron-vortex'?['mode','cylinderRadiusR','bDotRate','bField0','particleChargeRatio','particleInitRadius']:
      ['mode','pendulumLengthL','solidDampingGamma','slottedDampingGamma','initialAngleDeg'];
    return keys.flatMap(k=>paramSchema.filter(f=>f.key===k));
  },
  engine:{createInitialState,step:stepEddyVortex,computeObservables,checkInvariants},
  layers:[{id:'vortexRings',label:'磁场区域与感生环 / 阻尼极区',defaultVisible:true},{id:'particle',label:'试探粒子轨迹 / 双摆',defaultVisible:true}],
  telemetryChannels:channels,
  getTelemetryChannels:p=>p.mode==='betatron-vortex'?channels.filter(c=>!c.key.startsWith('solid')&&!c.key.startsWith('slotted')):channels.filter(c=>c.key.startsWith('solid')||c.key.startsWith('slotted')),
  getForceVectors:(s,p)=>{
    if(p.mode!=='betatron-vortex')return [];
    const o=computeObservables(s,p),eta=p.particleChargeRatio,origin={x:s.px,y:s.py};
    return [
      {id:'vortex-electric',label:'a_E',origin,force:{x:eta*o.Ex!,y:eta*o.Ey!},category:'electric',color:'#fbbf24',unit:'m/s²'},
      {id:'vortex-magnetic',label:'a_B',origin,force:{x:eta*s.vy*o.bLocal!,y:-eta*s.vx*o.bLocal!},category:'magnetic',color:'#38bdf8',unit:'m/s²'}
    ];
  },
  referenceFrames:[{id:'eddy-probe',label:'试探粒子随动（仅涡旋）',
    getOrigin:(s,p)=>p.mode==='betatron-vortex'?{x:s.px,y:s.py}:{x:0,y:0},getVelocity:(s,p)=>p.mode==='betatron-vortex'?{x:s.vx,y:s.vy}:{x:0,y:0}}],
  getDirectScalarGroups:(p,v)=>{
    const groups:DirectScalarGroup[]=[];
    if(p.mode==='betatron-vortex'){
      if(![p.cylinderRadiusR,p.particleInitRadius,p.bField0,p.bDotRate].every(Number.isFinite))return groups;
      const R=rFor(p),initial=createInitialState(p),follow=Math.hypot(initial.px,initial.py)>4*R;
      if(!follow&&(p.bField0!==0||p.bDotRate!==0)){
        // B glyphs are at (0, 0.42R); if B0=0 but dB/dt!=0, anchor to
        // the first actually painted induced-E ring instead.
        const position=p.bField0!==0?{x:0,y:.42*R}:{x:.48*R*Math.cos(Math.PI/5),y:.48*R*Math.sin(Math.PI/5)};
        groups.push({id:'vortex-field-inputs',label:'柱内磁场 · B₀ / dB/dt',keys:['bField0','bDotRate'],position,requiredLayer:'vortexRings'});
      }
    }else if(p.mode==='eddy-damping-compare'){
      const L=lFor(p),theta=p.initialAngleDeg*Math.PI/180;
      if(Number.isFinite(L)&&Number.isFinite(theta)){
        if(Number.isFinite(p.solidDampingGamma)){
          groups.push({id:'solid-board-damping',label:'整块铜板 · 等效阻尼率 γ',keys:['solidDampingGamma'],
            position:plateScalarAnchor(-1,theta,L,v),requiredLayer:'particle'});
        }
        if(Number.isFinite(p.slottedDampingGamma)){
          groups.push({id:'slotted-board-damping',label:'开槽铜板 · 等效阻尼率 γ',keys:['slottedDampingGamma'],
            position:plateScalarAnchor(1,theta,L,v),requiredLayer:'particle'});
        }
      }
    }
    return groups;
  },
  getControlHandles:(s,p,v)=>{
    if(!isDirectInitialEddyState(s))return [];
    if(p.mode==='betatron-vortex'){
      if(![s.px,s.py,p.cylinderRadiusR,p.particleInitRadius].every(Number.isFinite))return [];
      const R=rFor(p);
      return [
        {id:'cyl-radius',label:'R='+p.cylinderRadiusR.toFixed(1)+' m',position:{x:0,y:R},
          hitSegment:{from:{x:-.35*R,y:R},to:{x:.35*R,y:R}},handleKind:'radius' as const,
          color:'#38bdf8',showWhenIdle:false,requiredLayer:'vortexRings',
          onDrag:(wp):Record<string,number>=>{
            if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
            const value=snapEddyInput(Math.hypot(wp.x,wp.y),.4,1.8,.1);
            return value===undefined?{}:{cylinderRadiusR:value};
          }},
        {id:'particle-initial-radius',label:'r₀='+p.particleInitRadius.toFixed(2)+' m',
          position:{x:s.px,y:s.py},hitSegment:{from:{x:.55*s.px,y:.55*s.py},to:{x:s.px,y:s.py}},handleKind:'radius' as const,color:'#4ade80',
          showWhenIdle:false,requiredLayer:'particle',
          onDrag:(wp):Record<string,number>=>{
            if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
            const value=snapEddyInput(Math.hypot(wp.x,wp.y),.3,1.8,INITIAL_ORBIT_RADIUS_STEP_M);
            return value===undefined?{}:{particleInitRadius:value};
          }}
      ];
    }
    if(p.mode==='eddy-damping-compare'&&[p.pendulumLengthL,p.initialAngleDeg,s.solidTheta,s.slottedTheta].every(Number.isFinite)){
      const L=lFor(p),theta=s.solidTheta,pivot=eddyPivot(-1,L,v),
        end=eddyDisplayBob(-1,theta,L,v),mid={x:(pivot.x+end.x)/2,y:(pivot.y+end.y)/2},
        ray={x:mid.x/L,y:mid.y/L},rayNorm2=ray.x*ray.x+ray.y*ray.y;
      return [
        {id:'pendulum-length',label:'摆长 L='+p.pendulumLengthL.toFixed(1)+' m',position:mid,
          hitSegment:{from:pivot,to:mid},nearestAnchorGroup:'eddy-pendulum',
          handleKind:'point' as const,color:'#38bdf8',showWhenIdle:false,requiredLayer:'particle',
          // The whole comparison layout is drawn linearly in L. Project onto the exact
          // midpoint ray from the fixed diagram origin instead of a pivot that also moves with L.
          onDrag:(wp):Record<string,number>=>{
            if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y)||!Number.isFinite(rayNorm2)||rayNorm2<=0)return {};
            const raw=(wp.x*ray.x+wp.y*ray.y)/rayNorm2;
            const value=snapEddyInput(raw,.5,1.6,.1);
            return value===undefined?{}:{pendulumLengthL:value};
          }},
        {id:'pendulum-angle',label:'初角='+p.initialAngleDeg+'°',position:end,origin:pivot,
          hitSegment:{from:mid,to:end},nearestAnchorGroup:'eddy-pendulum',
          handleKind:'angle' as const,color:'#fbbf24',showWhenIdle:false,requiredLayer:'particle',
          onDrag:(wp):Record<string,number>=>{
            if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
            const degrees=Math.atan2(wp.x-pivot.x,pivot.y-wp.y)*180/Math.PI;
            const value=snapEddyInput(degrees,-60,60,5);
            return value===undefined?{}:{initialAngleDeg:value};
          }}
      ];
    }
    return [];
  },
  sceneSerializer:{exportScene:(_s,p)=>({schemaVersion:'2.0',modelId:'em-eddy-vortex-field',title:'感生涡旋电场与电磁阻尼',params:p}),
    importScene:dsl=>dsl.params as Partial<EddyVortexParams>},
  exportDiagramIR:(s,p)=>{
    const primitives:DiagramPrimitive[]=[],damping=p.mode==='eddy-damping-compare',R=rFor(p),L=lFor(p),o=computeObservables(s,p);
    const mag=o.eVortexMag??0,follow=!damping&&Math.hypot(s.px,s.py)>7*R;
    // For the stock exit case, show the real cylinder, the actual trajectory
    // and the exact crossing marker in one common physical scale. Very long
    // histories use an explicitly labelled local window, never a fake origin.
    let first=s.trail.length;
    // Retain a contiguous suffix only: a point filter could invent chords
    // between separate visits to the local window.
    if(follow)while(first>0&&Math.hypot(s.trail[first-1]!.x-s.px,s.trail[first-1]!.y-s.py)<=2*R)first--;
    const trail=follow?s.trail.slice(first):s.trail;
    const a=p.bDotRate===0?R:1.65*R;
    const bounds=damping?{minX:-2.65*L,maxX:2.65*L,minY:-.72*L,maxY:.65*L}:follow?{
      minX:s.px-1.8*R,maxX:s.px+1.8*R,minY:s.py-2.2*R,maxY:s.py+2.2*R}:{
      minX:Math.min(-a,s.px-.4*R,...trail.map(q=>q.x-.04*R)),maxX:Math.max(a,s.px+.4*R,...trail.map(q=>q.x+.04*R)),
      minY:Math.min(-a,s.py-.4*R,...trail.map(q=>q.y-.04*R)),maxY:Math.max(a,s.py+.4*R,...trail.map(q=>q.y+.04*R))};
    // Print-only framing: fixed-size labels in reserved rows, one uniform world
    // scale for all apparatus coordinates. The canvas camera and physics are untouched.
    const width=960,height=680,dx=Math.max(.01,bounds.maxX-bounds.minX),dy=Math.max(.01,bounds.maxY-bounds.minY);
    const scale=Math.min(780/dx,380/dy),cx=(bounds.minX+bounds.maxX)/2,cy=(bounds.minY+bounds.maxY)/2;
    const world=(x:number,y:number)=>({x:cx+(x-480)/scale,y:cy+(310-y)/scale});
    const lo=world(28,652),hi=world(932,28),viewBox={minX:lo.x,minY:lo.y,maxX:hi.x,maxY:hi.y};
    const text=(x:number,y:number,value:string,align:'start'|'middle'|'end'='middle',font=22)=>primitives.push({kind:'text',...world(x,y),text:value,align,svgFontSize:font});
    const row=(y:number,left:string,right:string)=>{text(48,y,left,'start',20);text(490,y,right,'start',20);};
    const rule=(y:number)=>{const a=world(48,y),b=world(912,y);primitives.push({kind:'line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,strokeWidth:1});};

    const num=(v:number,n=3)=>v.toFixed(n);
    if(damping){
      text(480,48,'整块与开槽铜板 · 等效电磁阻尼','middle',26);
      text(480,82,'相同摆长 L='+num(L,2)+' m · 虚线为等效阻尼极区（非真实磁极）');
      for(const side of [-1,1]){
        const solid=side<0,th=solid?s.solidTheta:s.slottedTheta,b=bob(side,th,L),px=side*1.4*L;
        primitives.push({kind:'line',x1:px,y1:.5*L,x2:b.x,y2:b.y,strokeWidth:2},{kind:'circle',cx:px,cy:.5*L,r:.025*L,fill:true});
        if(solid)primitives.push({kind:'rect',x:b.x-.22*L,y:b.y-.15*L,width:.44*L,height:.3*L});
        else{
          const points=[{x:b.x-.22*L,y:b.y+.15*L},{x:b.x+.22*L,y:b.y+.15*L},{x:b.x+.22*L,y:b.y-.15*L}];
          for(let i=0;i<3;i++){const x=b.x+(.22-.105*(i+1))*L;points.push({x:x+.018*L,y:b.y-.15*L},{x:x+.018*L,y:b.y+.055*L},{x:x-.018*L,y:b.y+.055*L},{x:x-.018*L,y:b.y-.15*L});}
          points.push({x:b.x-.22*L,y:b.y-.15*L},{x:b.x-.22*L,y:b.y+.15*L});primitives.push({kind:'polyline',points});
        }
        const pts=Array.from({length:25},(_,i)=>bob(side,-.45+.9*i/24,L));primitives.push({kind:'polyline',points:pts,dashed:true});
      }
      text(245,525,'整块铜板');text(715,525,'开槽铜板');rule(542);
      row(570,'θ='+num(o.solidAngleDeg!,1)+'° · γ='+num(p.solidDampingGamma,2)+' s⁻¹','θ='+num(o.slottedAngleDeg!,1)+'° · γ='+num(p.slottedDampingGamma,2)+' s⁻¹');
      row(600,'Q/m='+num(o.solidHeatSpecific!)+' J/kg','Q/m='+num(o.slottedHeatSpecific!)+' J/kg');
      row(630,'机械能/m='+num(o.solidEnergySpecific!)+' J/kg','机械能/m='+num(o.slottedEnergySpecific!)+' J/kg');
      text(480,655,'t='+num(s.t)+' s · 机械能与耗散热之和守恒','middle',18);
    }else{
      text(480,48,'柱对称磁场与试探粒子 · 当前物理状态','middle',26);
      text(480,82,'柱内 B='+num(s.bCurrent)+' T · R='+num(R,2)+' m · dB/dt='+num(p.bDotRate,2)+' T/s');
      if(!follow){
        primitives.push({kind:'circle',cx:0,cy:0,r:R});
        if(s.bCurrent!==0)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
          const x=i*.38*R,y=j*.38*R;if(Math.hypot(x,y)>.86*R||Math.hypot(x-s.px,y-s.py)<.18*R)continue;
          primitives.push({kind:'fieldSymbol',x,y,symbol:s.bCurrent>0?'dot':'cross'});
        }
        if(p.bDotRate!==0)for(const f of [.5,1.35]){
          primitives.push({kind:'circle',cx:0,cy:0,r:R*f,dashed:true});
          const dir=-Math.sign(p.bDotRate),t=Math.PI/5,z=t+dir*.2;
          primitives.push({kind:'arrow',x1:R*f*Math.cos(t),y1:R*f*Math.sin(t),x2:R*f*Math.cos(z),y2:R*f*Math.sin(z)});
        }
      }
      primitives.push({kind:'trajectory',points:trail,strokeWidth:2},{kind:'circle',cx:s.px,cy:s.py,r:.04*R,fill:true});
      const event=s.events.filter(e=>e.id.startsWith('vortex-boundary-exit-')&&e.position).at(-1);
      if(event?.position&&!follow)primitives.push({kind:'circle',cx:event.position.x,cy:event.position.y,r:.055*R});
      const e=evalVortexField(s.px,s.py,R,p.bDotRate);
      if(mag>0)primitives.push({kind:'arrow',x1:s.px,y1:s.py,x2:s.px+e.Ex/mag*.35*R,y2:s.py+e.Ey/mag*.35*R});
      const local=s.particleInCore?'柱内':'柱外';
      text(480,525,follow?'磁区在视窗外；局部轨迹截取，r 保持真实值':p.bDotRate===0?'实圆：磁区边界 · 无感生电场环 · ⊙/⊗：有向 B':'实圆：磁区边界 · 虚圆及箭头：感生电场方向');
      rule(542);
      row(570,'r='+num(o.particleRadius!)+' m · '+local,'局部 B='+num(o.bLocal!)+' T · |E|='+num(mag)+' V/m');
      row(600,'q/m='+num(p.particleChargeRatio,2)+' C/kg','v='+num(o.particleSpeed!)+' m/s · K/m='+num(o.specificKineticEnergy!)+' J/kg');
      text(480,630,'t='+num(s.t)+' s · '+(s.boundaryAmbiguous?'理想边界不适定，已暂停':event?'最近出界 t='+num(event.time)+' s'+(follow?'（事件不在视窗）':'（空心点）'):p.particleChargeRatio===0?'中性粒子：不受电磁力':p.bDotRate===0?'磁力不做功':'感生电场可做功'));
    }
    return {width,height,viewBox,title:damping?'整块与开槽铜板等效阻尼':'柱对称感生电场',primitives};
  },
  renderCanvas:(ctx,s,p,v,layers)=>{
    const m=createWorldMapper(v),paper=v.theme==='projector',ink=paper?'#0f172a':'#e2e8f0',muted=paper?'#475569':'#94a3b8',
      blue=paper?'#0369a1':'#38bdf8',gold=paper?'#92400e':'#fbbf24',rose=paper?'#be123c':'#fb7185',green=paper?'#166534':'#4ade80',labels:CanvasLabel[]=[];
    const mark=eddyTeachingMark(v.width,v.height),stroke=Math.max(1,.85*mark);
    const label=(id:string,x:number,y:number,text:string,color=ink,font='13px sans-serif',screenDy=0)=>{const q=m.toScreen(x,y);labels.push({id,x:q.x,y:q.y+screenDy,text,color,height:22*mark,font:font.replace(/(\d+(?:\.\d+)?)px/,(_,n)=>Math.round(Number(n)*mark)+'px')});};
    const line=(x1:number,y1:number,x2:number,y2:number,c:string,w=1.5)=>{
      const a=m.toScreen(x1,y1),b=m.toScreen(x2,y2);ctx.strokeStyle=c;ctx.lineWidth=w*stroke;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
    };
    const arrow=(x1:number,y1:number,x2:number,y2:number,c:string)=>{
      const a=m.toScreen(x1,y1),b=m.toScreen(x2,y2),dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy);if(n<1e-8)return;
      line(x1,y1,x2,y2,c,1.8);const u=dx/n,w=dy/n,h=Math.min(9*stroke,n*.36);ctx.fillStyle=c;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-h*u+h*.43*w,b.y-h*w-h*.43*u);ctx.lineTo(b.x-h*u-h*.43*w,b.y-h*w+h*.43*u);ctx.closePath();ctx.fill();
    };
    const dot=(x:number,y:number,r:number,c:string)=>{const q=m.toScreen(x,y);ctx.fillStyle=c;ctx.beginPath();ctx.arc(q.x,q.y,Math.max(3*mark,m.len(r)),0,2*Math.PI);ctx.fill();};
    ctx.save();
    if(p.mode==='eddy-damping-compare'){
      const L=lFor(p),o=computeObservables(s,p),portrait=eddyPortrait(v);
      for(const side of [-1,1]){
        const solid=side<0,th=solid?s.solidTheta:s.slottedTheta,b=eddyDisplayBob(side,th,L,v),pivot=eddyPivot(side,L,v),px=pivot.x,py=pivot.y,col=solid?rose:green;
        if(layers.has('vortexRings')){
          // Angular overlap is explicitly a phenomenological pole-gap region.
          const q=m.toScreen(px,py),r=m.len(L),a=Math.PI/2-.45,z=Math.PI/2+.45;
          ctx.save();ctx.strokeStyle=paper?'rgba(3,105,161,.18)':'rgba(56,189,248,.16)';ctx.lineWidth=m.len(.37*L);
          ctx.beginPath();ctx.arc(q.x,q.y,r,a,z);ctx.stroke();ctx.strokeStyle=blue;ctx.lineWidth=1.2*stroke;ctx.setLineDash([4,4]);
          ctx.beginPath();ctx.arc(q.x,q.y,r,a,z);ctx.stroke();ctx.restore();
          label('gap-'+side,px,portrait?py-1.40*L:py-1.185*L,'等效阻尼极区 · f='+dampingOverlap(th).toFixed(2),muted,'13px sans-serif',portrait?0:12*mark);
        }
        if(layers.has('particle')){
          dot(px,py,.035*L,ink);line(px,py,b.x,b.y,muted,2.5);
          const a=m.toScreen(b.x-.22*L,b.y+.15*L),c=m.toScreen(b.x+.22*L,b.y-.15*L),w=c.x-a.x,h=c.y-a.y;
          const grad=ctx.createLinearGradient(a.x,a.y,c.x,c.y);grad.addColorStop(0,paper?'#fde68a':'#fbd38d');grad.addColorStop(.45,paper?'#b45309':'#c08446');grad.addColorStop(1,paper?'#92400e':'#5e351e');
          ctx.fillStyle=grad;ctx.strokeStyle=col;ctx.lineWidth=1.3*stroke;
          if(solid){ctx.fillRect(a.x,a.y,w,h);ctx.strokeRect(a.x,a.y,w,h);}
          else{
            // Real gaps in the drawn conductor; no background-colour erasure.
            ctx.fillRect(a.x,a.y,w,h*.3);ctx.strokeRect(a.x,a.y,w,h*.3);
            for(let i=0;i<4;i++){const x=a.x+i*w*.255;ctx.fillRect(x,a.y+h*.3,w*.21,h*.7);ctx.strokeRect(x,a.y+h*.3,w*.21,h*.7);}
          }
          // Both readout rows are strictly above the real pivot in landscape
          // (including short portrait-host Story). A generic label solver
          // could otherwise move the angle caption down across the rod.
          label('type-'+side,px,portrait?py+.56*L:py,solid?'整块铜板':'开槽铜板',col,'bold 15px sans-serif',portrait?0:-42*mark);
          label('angle-'+side,px,portrait?py+.30*L:py,'θ='+(th*180/Math.PI).toFixed(1)+'° · γ='+(solid?p.solidDampingGamma:p.slottedDampingGamma).toFixed(2)+' s⁻¹',ink,'13px sans-serif',portrait?0:-16*mark);
          // The lowest possible copper edge is py-1.15L; the pole-gap arc reaches
          // py-1.185L. Reserve two scalar rows below both, independent of angle.
          label('heat-'+side,px,portrait?py-1.64*L:py-1.185*L,'Q/m='+(solid?o.solidHeatSpecific!:o.slottedHeatSpecific!).toFixed(3)+' J/kg',gold,'13px sans-serif',portrait?0:36*mark);
        }
      }
      // Narrow comparison has deliberately allocated title/readout bands.
      // Generic label relocation can move a lower readout across the actual rod.
      // The fit allocates the readout bands. Keep both columns/rows
      // fixed relative to their own physical pivots; never push text through a rod.
      ctx.textAlign='center';ctx.textBaseline='middle';
      if(!portrait&&v.width<=500){
        for(const row of ['type','angle','gap','heat']){
          const a=labels.find(item=>item.id===row+'--1'),b=labels.find(item=>item.id===row+'-1');
          if(!a||!b)continue;
          const measure=(item:CanvasLabel)=>{
            ctx.font=item.font??'13px sans-serif';
            const m=ctx.measureText(item.text);
            return {x:item.x,l:Number.isFinite(m.actualBoundingBoxLeft)?m.actualBoundingBoxLeft:m.width/2,r:Number.isFinite(m.actualBoundingBoxRight)?m.actualBoundingBoxRight:m.width/2};
          };
          [a.x,b.x]=eddyCompactCaptionPair(v.width,measure(a),measure(b));
        }
      }
      for(const item of labels){
        ctx.font=item.font??'13px sans-serif';ctx.fillStyle=item.color;
        ctx.fillText(item.text,item.x,item.y);
      }
      ctx.restore();return;
    }
    const R=rFor(p),c=m.toScreen(0,0),r=m.len(R),follow=Math.hypot(s.px,s.py)>4*R;
    // With zero ramp only the real cylinder is drawn, not the outer E rings.
    const zeroCore=p.bDotRate===0&&!follow&&Math.hypot(s.px,s.py)<=R;
    if(layers.has('vortexRings')&&!follow){
      const grad=ctx.createRadialGradient(c.x-r*.25,c.y-r*.25,0,c.x,c.y,r);grad.addColorStop(0,paper?'rgba(3,105,161,.05)':'rgba(56,189,248,.20)');grad.addColorStop(1,paper?'rgba(3,105,161,.10)':'rgba(56,189,248,.04)');
      ctx.fillStyle=grad;ctx.strokeStyle=blue;ctx.lineWidth=2*stroke;ctx.beginPath();ctx.arc(c.x,c.y,r,0,2*Math.PI);ctx.fill();ctx.stroke();
      if(s.bCurrent!==0)for(let ix=-2;ix<=2;ix++)for(let iy=-2;iy<=2;iy++){
        const x=ix*.42*R,y=iy*.42*R;if(x*x+y*y>R*R*.85)continue;const q=m.toScreen(x,y);
        ctx.strokeStyle=blue;ctx.fillStyle=blue;ctx.lineWidth=1;ctx.beginPath();ctx.arc(q.x,q.y,4,0,2*Math.PI);ctx.stroke();
        if(s.bCurrent>0){ctx.beginPath();ctx.arc(q.x,q.y,1.4,0,2*Math.PI);ctx.fill();}
        else{ctx.beginPath();ctx.moveTo(q.x-2.5,q.y-2.5);ctx.lineTo(q.x+2.5,q.y+2.5);ctx.moveTo(q.x+2.5,q.y-2.5);ctx.lineTo(q.x-2.5,q.y+2.5);ctx.stroke();}
      }
      if(p.bDotRate!==0)for(const f of [.48,.86,1.3,1.65]){
        ctx.strokeStyle=gold;ctx.globalAlpha=paper?.85:.55;ctx.lineWidth=1.3*stroke;ctx.beginPath();ctx.arc(c.x,c.y,r*f,0,2*Math.PI);ctx.stroke();ctx.globalAlpha=1;
        const dir=-Math.sign(p.bDotRate),a=Math.PI/5,b=a+dir*.15;
        arrow(R*f*Math.cos(a),R*f*Math.sin(a),R*f*Math.cos(b),R*f*Math.sin(b),gold);
      }
      label('core',0,zeroCore?R:1.85*R,'柱内 B='+s.bCurrent.toFixed(3)+' T · R='+R.toFixed(2)+' m',ink,'bold 14px sans-serif',zeroCore?-16*mark:0);
      label('ramp',0,zeroCore?-R:-1.85*R,'dB/dt='+p.bDotRate.toFixed(2)+' T/s · '+(p.bDotRate===0?'E=0':p.bDotRate>0?'E 顺时针':'E 逆时针'),gold,'13px sans-serif',zeroCore?16*mark:0);
    }
    if(layers.has('particle')){
      if(s.trail.length>1){
        ctx.strokeStyle=green;ctx.lineWidth=1.8*stroke;ctx.beginPath();s.trail.forEach((a,i)=>{const q=m.toScreen(a.x,a.y);if(i===0)ctx.moveTo(q.x,q.y);else ctx.lineTo(q.x,q.y);});ctx.stroke();
      }
      ctx.save();if(!paper){ctx.shadowColor=green;ctx.shadowBlur=13;}dot(s.px,s.py,.035*R,green);ctx.restore();
      const e=evalVortexField(s.px,s.py,R,p.bDotRate),mag=Math.hypot(e.Ex,e.Ey);
      if(mag>0)arrow(s.px,s.py,s.px+.34*R*e.Ex/mag,s.py+.34*R*e.Ey/mag,gold);
      // Keep the exact local value in a dedicated band outside the magnetic rings.
      // Neutral particles follow a straight line. Once the camera follows them,
      // their history lies behind the particle, not in the forward readout lane.
      // Keep both full captions ahead of that trail (world y is up).
      const followSide=follow&&p.particleChargeRatio===0&&s.vy<0?-1:1;
      const readoutY=follow?s.py+followSide*.50*R:Math.min(-2.38*R,s.py-.90*R);
      label('particle',follow?s.px:0,zeroCore?-R:readoutY,'粒子处 |E|='+mag.toFixed(3)+' V/m · '+(s.particleInCore?'柱内':'柱外'),green,'13px sans-serif',zeroCore?40*mark:0);
      if(follow)label('follow',s.px,s.py+followSide*R,p.bDotRate===0?'磁区在视窗外，局部 B=E=0':'磁区在视窗外，B局部=0，感生电场仍存在',muted);
      if(s.boundaryAmbiguous)label('ambiguous',s.px,s.py-.24*R,'理想突变边界切向不适定 · 暂停',rose);
    }
    resolveAndDrawLabels(ctx,labels,v.width,v.height,v.hostLabelObstacles??[]);ctx.restore();
  },
  formatFormulas:(s,p)=>{
    const o=computeObservables(s,p);
    return p.mode==='betatron-vortex'?[
      {id:'vortex-law',label:'逆时针为正的感生环流',latex:'\\oint\\mathbf E\\cdot d\\mathbf l=-\\dot B A_{\\rm overlap}',substitutedLatex:'\\dot B='+p.bDotRate.toFixed(2)+'\\,\\mathrm{T/s},\\quad |E|='+o.eVortexMag!.toFixed(3)+'\\,\\mathrm{V/m}'},
      {id:'vortex-field',label:'柱内正比 r；柱外反比 r',latex:'E_\\theta=\\begin{cases}-\\dot B r/2&r\\le R\\\\-\\dot B R^2/(2r)&r>R\\end{cases}',substitutedLatex:'r='+o.particleRadius!.toFixed(3)+'\\,\\mathrm m,\\quad B_{\\rm local}='+o.bLocal!.toFixed(3)+'\\,\\mathrm T'},
      {id:'vortex-energy',label:'单位质量功—能关系',latex:'\\Delta(K/m)=\\int (q/m)\\mathbf E\\cdot\\mathbf v\\,dt',substitutedLatex:'K/m='+o.specificKineticEnergy!.toFixed(4)+'\\,\\mathrm{J/kg}'}
    ]:[
      {id:'damping-equation',label:'等效线性阻尼率，非完整涡流求解',latex:'\\ddot\\theta=-g\\sin\\theta/L-2\\gamma f(\\theta)\\dot\\theta',substitutedLatex:'\\gamma_s='+p.solidDampingGamma.toFixed(2)+',\\quad\\gamma_l='+p.slottedDampingGamma.toFixed(2)},
      {id:'damping-energy',label:'各自的机械能与耗散热（单位质量）',latex:'(E+Q)/m=E_0/m,\\quad\\dot Q/m=2\\gamma f L^2\\omega^2',substitutedLatex:'Q_s/m='+o.solidHeatSpecific!.toFixed(3)+',\\quad Q_l/m='+o.slottedHeatSpecific!.toFixed(3)+'\\,\\mathrm{J/kg}'}
    ];
  }
}),{fitEddyViewport,eddyBoundsFit,eddyDiagramBounds});
export default emEddyVortexFieldPlugin;
