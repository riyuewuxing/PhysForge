import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import { createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type ControlHandle, type DiagramPrimitive, type DirectScalarGroup, type ParamFieldSpec, type TelemetryChannelSpec, type Viewport } from '@physforge/sim-sdk';
import { wireframePresets } from './presets.js';
import {
  checkInvariants,
  fieldAtWorldY,
  computeObservables,
  createInitialState,
  stepWireframeRotation,
  type WireframeParams,
  type WireframeState
} from './engine.js';

const CIRCUIT_RESISTANCE_STEP_OHM = .1;

const paramSchema: readonly ParamFieldSpec<WireframeParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '切割类型',
    defaultValue: 'wireframe-gravity-fall',
    options: [
      { value: 'wireframe-gravity-fall', label: '闭合线框进出多区域磁场' },
      { value: 'rotating-rod', label: '金属棒绕端点转动切割' },
      { value: 'faraday-disk', label: '法拉第铜盘发电机' }
    ]
  },
  {
    key: 'loopShape',
    kind: 'select',
    label: '线框几何形状',
    defaultValue: 'square',
    options: [
      { value: 'square', label: '正方形线框' },
      { value: 'triangle', label: '底边在下的三角形线框' },
      { value: 'circle', label: '圆形线框' }
    ]
  },
  {
    key: 'fieldProfile',
    kind: 'select',
    label: '磁场区域分布',
    defaultValue: 'dual-opposite',
    options: [
      { value: 'single-zone', label: '单一匀强磁场区' },
      { value: 'dual-opposite', label: '反向双区域磁场 (+B / -B)' },
      { value: 'linear-gradient', label: '竖直梯度变化磁场 B(y)' }
    ]
  },
  { key: 'magneticB', kind: 'number', label: '有向磁感应强度 B₀', unit: 'T', min: -3, max: 3, step: 0.1, defaultValue: 1.5 },
  { key: 'loopSizeL', kind: 'number', label: '线框尺寸/杆长 L', unit: 'm', min: 0.3, max: 1.4, step: 0.1, defaultValue: 0.8 },
  { key: 'zoneHeightH', kind: 'number', label: '单磁场区高度 H', unit: 'm', min: 0.5, max: 2.0, step: 0.1, defaultValue: 1.0 },
  { key: 'massM', kind: 'number', label: '线框质量 m', unit: 'kg', min: 0.1, max: 3, step: 0.1, defaultValue: 0.5 },
  { key: 'resistanceR', kind: 'number', label: '线框总电阻 R', unit: 'Ω', min: 0.2, max: 5, step: CIRCUIT_RESISTANCE_STEP_OHM, defaultValue: 1.0 },
  { key: 'initialVy', kind: 'number', label: '初始下落速度 v₀', unit: 'm/s', min: 0, max: 6, step: 0.5, defaultValue: 2.0 },
  { key: 'omegaRadS', kind: 'number', label: '有向转动角速度 ω', unit: 'rad/s', min: -10, max: 10, step: 0.5, defaultValue: 4.0 },
  { key: 'gravityEnabled', kind: 'boolean', label: '包含重力自由下落', defaultValue: true }
];


const liveFormulas: readonly LiveFormulaSpec[] = [{
  "id": "induced-current",
  "title": "纯电阻闭合线框的感应电流",
  "latex": "I=\\frac{\\mathcal E}{\\htmlClass{pf-live-var}{\\htmlData{param=resistanceR}{R}}}",
  "bindings": [
    {
      "tokenKey": "resistanceR",
      "paramKey": "resistanceR",
      "label": "线框总电阻 R",
      "unit": "Ω",
      "min": 0.2,
      "max": 5,
      "step": CIRCUIT_RESISTANCE_STEP_OHM,
      "precision": 2
    }
  ]
}];

const channels:readonly TelemetryChannelSpec[]=[
  {key:'fluxWb',label:'实际磁通 Φ',unit:'Wb',color:'#38bdf8'},
  {key:'emfV',label:'有向感应电动势',unit:'V',color:'#fbbf24'},
  {key:'currentA',label:'有向感应电流',unit:'A',color:'#4ade80'},
  {key:'ampereForceN',label:'有向安培力 Fᵧ',unit:'N',color:'#f472b6'},
  {key:'centerY',label:'线框中心 y',unit:'m',color:'#a78bfa'},
  {key:'vy',label:'有向速度 vᵧ',unit:'m/s',color:'#60a5fa'},
  {key:'cuttingFactorWbPerM',label:'磁通梯度 G',unit:'Wb/m',color:'#f472b6'},
  {key:'jouleHeatJ',label:'累计焦耳热 Q',unit:'J',color:'#fb923c'},
  {key:'sweptFluxWb',label:'累计扫过磁通（非盘面）',unit:'Wb',color:'#38bdf8'},
  {key:'emTorqueNm',label:'有向制动力矩',unit:'N·m',color:'#f472b6'},
  {key:'drivePowerW',label:'外部恒速驱动功率',unit:'W',color:'#4ade80'},
  {key:'driveWorkJ',label:'外部驱动功',unit:'J',color:'#fbbf24'}
];
/** Screen-space classroom ink. Compact views are unchanged; DPR never sets the scale. */
export function wireTeachingMark(width:number,height:number):number{
  if(!Number.isFinite(width)||!Number.isFinite(height)||width<=0||height<=0)return 1;
  return Math.max(1,Math.min(3.2,width/1200,height/680));
}
export interface WireSafeRect{left:number;right:number;top:number;bottom:number}
export function wireDiagramBounds(s:WireframeState,p:WireframeParams){
  const L=Math.max(.2,p.loopSizeL),H=Math.max(.4,p.zoneHeightH);
  if(p.mode!=='wireframe-gravity-fall')return {minX:-1.6*L,maxX:2.5*L,minY:-1.65*L,maxY:1.65*L};
  const low=p.fieldProfile==='single-zone'?-H:-2*H,follow=s.centerY<low-2.5*L;
  return {minX:-Math.max(1.65,1.6*L),maxX:Math.max(1.65,1.6*L),
    minY:follow?s.centerY-1.25*L:Math.min(low-.2,s.centerY-L*.8),
    maxY:follow?s.centerY+1.25*L:Math.max(.2,s.centerY+L*.8)};
}
export function fitWireViewport(s:WireframeState,p:WireframeParams,v:Viewport,safe:WireSafeRect):Viewport|null{
  const b=wireDiagramBounds(s,p),w=safe.right-safe.left,h=safe.bottom-safe.top;
  if(w<140||h<120)return null;
  // Falling-loop readouts occupy two real screen-space bands. At large
  // projection sizes their font grows, so their clearance must grow too.
  const vertical=p.mode==='wireframe-gravity-fall'?Math.max(70,2*(30*wireTeachingMark(v.width,v.height)+4)):70;
  const ppm=Math.min((w-(v.width<=500?60:100))/(b.maxX-b.minX),(h-vertical)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}
export function wireBoundsFit(s:WireframeState,p:WireframeParams,v:Viewport,safe:WireSafeRect){
  const b=wireDiagramBounds(s,p),m=createWorldMapper(v);
  const vertical=p.mode==='wireframe-gravity-fall'?Math.max(20,28*wireTeachingMark(v.width,v.height)):20;
  return m.toX(b.minX)>=safe.left+25&&m.toX(b.maxX)<=safe.right-25&&m.toY(b.maxY)>=safe.top+vertical&&m.toY(b.minY)<=safe.bottom-vertical;
}
function initialView(p:WireframeParams,v:{width:number;height:number}){
  const full={...v,dpr:1,scale:1,offsetX:0,offsetY:0},q=fitWireViewport(createInitialState(p),p,full,{left:30,right:v.width-30,top:25,bottom:v.height-25})??full;
  return {scale:q.scale,offsetRatioX:q.offsetX/v.width,offsetRatioY:q.offsetY/v.height};
}
function outline(y:number,L:number,shape:WireframeParams['loopShape']):{x:number;y:number}[]{
  const r=L/2;
  if(shape==='triangle')return [{x:0,y:y+r},{x:-r,y:y-r},{x:r,y:y-r},{x:0,y:y+r}];
  return [{x:-r,y:y+r},{x:r,y:y+r},{x:r,y:y-r},{x:-r,y:y-r},{x:-r,y:y+r}];
}
function isDirectInitialState(s:WireframeState):boolean{
  return Number.isFinite(s.t)&&s.t===0&&s.events.length===0;
}
function snapDirectInput(raw:number,min:number,max:number,step:number):number|undefined{
  if(!Number.isFinite(raw)||!Number.isFinite(min)||!Number.isFinite(max)||!Number.isFinite(step)||step<=0)return undefined;
  const bounded=Math.max(min,Math.min(max,raw)),decimals=(String(step).split('.')[1]??'').length;
  return Number((min+Math.round((bounded-min)/step)*step).toFixed(decimals));
}
function loopSizeAnchor(s:WireframeState,p:WireframeParams):{x:number;y:number}{
  const L=p.loopSizeL,cy=s.centerY;
  if(p.mode!=='wireframe-gravity-fall')return {x:L*Math.cos(s.angleRad),y:L*Math.sin(s.angleRad)};
  if(p.loopShape==='circle')return {x:L/2,y:cy};
  if(p.loopShape==='triangle')return {x:L/2,y:cy-L/2}; // real lower-right vertex of the base-down triangle
  return {x:L/2,y:cy+L/2}; // real upper-right corner of the square
}
function fallFieldGlyphAnchor(p:WireframeParams):{x:number;y:number}{
  const rows=p.fieldProfile==='linear-gradient'?6:3,H=p.zoneHeightH;
  const extent=p.fieldProfile==='linear-gradient'?2*H:H;
  return {x:-1.5+.5*3/7,y:-extent*(.5/rows)};
}
export const emWireframeRotationPlugin = Object.assign(defineSimulationPlugin<WireframeParams, WireframeState>({
  meta: {
    id: 'em-wireframe-rotation',
    title: '线框进出多区域磁场与旋转切割 (E05)',
    textbookRef: '人教版 选择性必修二 第二章',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  defaultView:{minScale:.0001,scale:(p,v)=>initialView(p,v).scale,offsetRatioX:(p,v)=>initialView(p,v).offsetRatioX,offsetRatioY:(p,v)=>initialView(p,v).offsetRatioY},
  paramSchema,
  getParamFields:p=>{
    const keys=p.mode==='wireframe-gravity-fall'?['mode','loopShape','fieldProfile','magneticB','loopSizeL','massM','resistanceR','zoneHeightH','initialVy','gravityEnabled']:
      ['mode','magneticB','loopSizeL','omegaRadS','resistanceR'];
    return keys.flatMap(key=>paramSchema.filter(f=>f.key===key).map(f=>f.key==='loopSizeL'&&p.mode!=='wireframe-gravity-fall'?{...f,label:p.mode==='faraday-disk'?'圆盘真实半径':'转动杆全长'}:f));
  },
  presets: wireframePresets,
  engine: {
    createInitialState,
    step: stepWireframeRotation,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'fields', label: '单/双/梯度磁场区域', defaultVisible: true },
    { id: 'conductor', label: '闭合线框或旋转导体', defaultVisible: true }
  ],
  telemetryChannels:channels,
  getTelemetryChannels:p=>{
    const keys=p.mode==='wireframe-gravity-fall'?['fluxWb','emfV','currentA','ampereForceN','centerY','vy','cuttingFactorWbPerM','jouleHeatJ']:
      ['emfV','emTorqueNm','currentA','drivePowerW','driveWorkJ','jouleHeatJ','sweptFluxWb',...(p.mode==='faraday-disk'?['fluxWb']:[])];
    return keys.flatMap(key=>channels.filter(c=>c.key===key));
  },
  getForceVectors: (state, params) =>
    params.mode === 'wireframe-gravity-fall'
      ? [
          {
            id: 'mg',
            label: 'mg',
            origin: { x: 0, y: state.centerY },
            force: { x: 0, y: params.gravityEnabled ? -params.massM * CLASSROOM_GRAVITY : 0 },
            category: 'gravity',
            color: '#f59e0b'
          },
          {
            id: 'ampere',
            label: 'F安',
            origin: { x: 0, y: state.centerY },
            force: { x: 0, y: state.ampereForceN },
            category: 'magnetic',
            color: '#fb7185'
          }
        ]
      : [],
  referenceFrames:[{id:'loop-comoving',label:'平动线框随动系',getOrigin:(s,p)=>({x:0,y:p.mode==='wireframe-gravity-fall'?s.centerY:0}),
    getVelocity:(s,p)=>({x:0,y:p.mode==='wireframe-gravity-fall'?s.vy:0})}],
  getDirectScalarGroups:p=>{
    const initial=createInitialState(p),groups:DirectScalarGroup[]=[];
    if(Number.isFinite(p.magneticB)&&p.magneticB!==0){
      const field=p.mode==='wireframe-gravity-fall'?fallFieldGlyphAnchor(p):{x:-.48*p.loopSizeL,y:.48*p.loopSizeL};
      groups.push({id:'field-B',label:'可见磁场 B₀',keys:['magneticB'],position:field,requiredLayer:'fields'});
    }
    if(p.mode==='wireframe-gravity-fall'){
      groups.push({id:'falling-loop-inputs',label:'闭合线框 · 质量与总电阻',keys:['massM','resistanceR'],
        position:loopSizeAnchor(initial,p),requiredLayer:'conductor'});
    }else{
      groups.push({id:'rotation-rate',label:'转轴 · 恒速驱动 ω',keys:['omegaRadS'],
        position:{x:0,y:0},requiredLayer:'conductor'});
      groups.push({id:'load-resistance',label:'负载 · 总电阻 R',keys:['resistanceR'],
        position:{x:1.92*p.loopSizeL,y:0},requiredLayer:'conductor'});
    }
    return groups;
  },
  getControlHandles:(s,p)=>{
    if(!isDirectInitialState(s)||![s.centerY,s.angleRad,p.loopSizeL,p.zoneHeightH].every(Number.isFinite))return [];
    const fall=p.mode==='wireframe-gravity-fall',L=p.loopSizeL,cy=s.centerY;
    const controls:ControlHandle[]=[{
      id:'loop-size',label:(fall?'线框边长 L=':p.mode==='faraday-disk'?'圆盘半径 L=':'转动杆全长 L=')+L.toFixed(1)+' m',
      position:loopSizeAnchor(s,p),handleKind:'radius',showWhenIdle:false,color:'#38bdf8',requiredLayer:'conductor',
      onDrag:(wp):Record<string,number>=>{
        if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
        const dx=wp.x,dy=wp.y-cy;
        const raw=fall?(p.loopShape==='circle'?2*Math.hypot(dx,dy):Math.SQRT2*Math.hypot(dx,dy)):Math.hypot(wp.x,wp.y);
        const value=snapDirectInput(raw,.3,1.4,.1);
        return value===undefined?{}:{loopSizeL:value};
      }
    }];
    if(fall){
      const low=p.fieldProfile==='single-zone'?-p.zoneHeightH:-2*p.zoneHeightH;
      const follows=s.centerY<low-2.5*L;
      if(!follows){
        const boundaryY=p.fieldProfile==='dual-opposite'?-p.zoneHeightH:low;
        controls.push({
          id:'field-zone-height',label:'磁场边界 H='+p.zoneHeightH.toFixed(1)+' m',
          position:{x:-1.5,y:boundaryY},
          hitSegment:{from:{x:-1.5,y:boundaryY},to:{x:1.5,y:boundaryY}},
          handleKind:'point',showWhenIdle:false,requiredLayer:'fields',color:'#38bdf8',
          onDrag:(wp):Record<string,number>=>{
            if(!Number.isFinite(wp.y))return {};
            const divisor=p.fieldProfile==='linear-gradient'?2:1;
            const value=snapDirectInput(Math.abs(wp.y)/divisor,.5,2,.1);
            return value===undefined?{}:{zoneHeightH:value};
          }
        });
      }
    }
    return controls;
  },
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'em-wireframe-rotation',
      title: '线框进出磁场与旋转切割',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<WireframeParams>
  },
  exportDiagramIR:(s,p)=>{
    const L=p.loopSizeL,H=p.zoneHeightH,primitives:DiagramPrimitive[]=[];
    const fall=p.mode==='wireframe-gravity-fall',low=p.fieldProfile==='single-zone'?-H:-2*H,follow=fall&&s.centerY<low-2.5*L;
    const half=L/2;
    const bounds=fall?(follow?{minX:-.85*L,maxX:1.15*L,minY:s.centerY-.65*L,maxY:s.centerY+.65*L}:{
      minX:-1.5,maxX:1.5,minY:Math.min(low,s.centerY-half),maxY:Math.max(0,s.centerY+half)}):{minX:-L,maxX:2.15*L,minY:-L,maxY:L};
    // Print-only framing: fixed-size labels in reserved rows, one uniform world
    // scale for all apparatus coordinates. The canvas camera and physics are untouched.
    const width=960,height=680,dx=Math.max(.01,bounds.maxX-bounds.minX),dy=Math.max(.01,bounds.maxY-bounds.minY);
    const scale=Math.min(780/dx,380/dy),cx=(bounds.minX+bounds.maxX)/2,cy=(bounds.minY+bounds.maxY)/2;
    const world=(x:number,y:number)=>({x:cx+(x-480)/scale,y:cy+(310-y)/scale});
    const lo=world(28,652),hi=world(932,28),viewBox={minX:lo.x,minY:lo.y,maxX:hi.x,maxY:hi.y};
    const text=(x:number,y:number,value:string,align:'start'|'middle'|'end'='middle',font=22)=>primitives.push({kind:'text',...world(x,y),text:value,align,svgFontSize:font});
    const row=(y:number,left:string,right:string)=>{text(48,y,left,'start',20);text(490,y,right,'start',20);};
    const rule=(y:number)=>{const a=world(48,y),b=world(912,y);primitives.push({kind:'line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,strokeWidth:1});};

    const arrow=(x1:number,y1:number,x2:number,y2:number)=>primitives.push({kind:'arrow',x1,y1,x2,y2});
    const line=(x1:number,y1:number,x2:number,y2:number,dashed=false,strokeWidth=2)=>primitives.push({kind:'line',x1,y1,x2,y2,dashed,strokeWidth});
    const num=(v:number,n=3)=>v.toFixed(n);
    if(fall){
      text(480,48,'闭合线框穿越磁场 · 当前物理状态','middle',26);
      const field=p.fieldProfile==='dual-opposite'?'双区 B₁='+num(p.magneticB,2)+' T，B₂='+num(-p.magneticB,2)+' T':p.fieldProfile==='linear-gradient'?'梯度区 B(y)=B₀(1−y/2H)，B₀='+num(p.magneticB,2)+' T':'单区 B='+num(p.magneticB,2)+' T';
      text(480,82,field+' · H='+num(H,2)+' m');
      if(!follow){
        const zones=p.fieldProfile==='dual-opposite'?[[0,-H],[-H,-2*H]]:[[0,low]];
        for(const [top,bottom] of zones){
          primitives.push({kind:'rect',x:-1.5,y:bottom!,width:3,height:top!-bottom!,dashed:true});
          const nr=p.fieldProfile==='linear-gradient'?5:3;
          for(let j=0;j<nr;j++)for(let i=0;i<7;i++){
            const x=-1.5+(i+.5)*3/7,y=top!+(bottom!-top!)*(j+.5)/nr,B=fieldAtWorldY(y,p);
            // Do not place a field glyph across the actual moving conductor.
            if(Math.abs(x)<half+.09&&Math.abs(y-s.centerY)<half+.09)continue;
            if(B!==0)primitives.push({kind:'fieldSymbol',x,y,symbol:B>0?'dot':'cross'});
          }
        }
      }
      if(p.loopShape==='circle')primitives.push({kind:'circle',cx:0,cy:s.centerY,r:half});
      else primitives.push({kind:'polyline',points:outline(s.centerY,L,p.loopShape)});
      primitives.push({kind:'circle',cx:0,cy:s.centerY,r:.025*L,fill:true});
      if(s.currentA!==0){
        const dir=Math.sign(s.currentA);
        if(p.loopShape==='square')arrow(-half,s.centerY+half*.35*dir,-half,s.centerY-half*.35*dir);
        else if(p.loopShape==='triangle'){const a=dir>0?.38:.72,b=dir>0?.72:.38;arrow(-half*a,s.centerY+half-L*a,-half*b,s.centerY+half-L*b);}
        else{const a=Math.PI-.32*dir,b=Math.PI+.32*dir;arrow(half*Math.cos(a),s.centerY+half*Math.sin(a),half*Math.cos(b),s.centerY+half*Math.sin(b));}
      }
      if(s.vy!==0)arrow(half+.16*L,s.centerY,half+.16*L,s.centerY+Math.sign(s.vy)*half*.72);
      text(480,525,follow?'磁区已在上方；图示随线框移动，y 保持真实坐标':'⊙：B>0（出纸面）　⊗：B<0（入纸面）');
      rule(542);
      row(570,'y='+num(s.centerY)+'m · vᵧ='+num(s.vy)+' m/s','Φ='+num(s.fluxWb)+' Wb · ℰ='+num(s.emfV)+' V');
      row(600,'I='+num(s.currentA)+' A · Fᵧ='+num(s.ampereForceN)+' N','Q='+num(s.jouleHeatJ)+' J · R='+num(p.resistanceR,2)+' Ω');
      text(480,634,'t='+num(s.t)+' s · '+(s.currentA>0?'I>0：逆时针':s.currentA<0?'I<0：顺时针':'I=0：无感应电流')+' · L='+num(L,2)+' m');
    }else{
      const disk=p.mode==='faraday-disk',x=L*Math.cos(s.angleRad),y=L*Math.sin(s.angleRad);
      text(480,48,disk?'法拉第铜盘 · 恒速驱动':'旋转导体棒 · 恒速驱动','middle',26);
      text(480,82,'B='+num(p.magneticB,2)+' T · ω='+num(p.omegaRadS,2)+' rad/s · '+(disk?'半径':'杆长')+' L='+num(L,2)+' m');
      primitives.push({kind:'circle',cx:0,cy:0,r:L,dashed:!disk});
      if(p.magneticB!==0)for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
        const fx=i*.4*L,fy=j*.4*L;if(Math.hypot(fx,fy)>.88*L||Math.abs(fx*Math.sin(s.angleRad)-fy*Math.cos(s.angleRad))<.09*L)continue;
        primitives.push({kind:'fieldSymbol',x:fx,y:fy,symbol:p.magneticB>0?'dot':'cross'});
      }
      line(0,0,x,y,false,4);primitives.push({kind:'circle',cx:0,cy:0,r:.035*L,fill:true},{kind:'circle',cx:x,cy:y,r:.035*L,fill:true});
      if(s.currentA!==0){const a=s.currentA>0?.2:.7,b=s.currentA>0?.7:.2;arrow(a*x,a*y,b*x,b*y);}
      // Dashed schematic fixed brushes and external load, not a rotating return conductor.
      const bx=1.38*L,rx=1.92*L,by=.72*L;
      line(0,0,bx,0,true,1);line(bx,0,bx,by,true,1);line(bx,by,rx,by,true,1);
      line(rx,by,rx,.20*L,true,1);line(rx,-.20*L,rx,-by,true,1);line(rx,-by,bx,-by,true,1);line(bx,-by,L,0,true,1);
      primitives.push({kind:'rect',x:rx-.14*L,y:-.20*L,width:.28*L,height:.4*L});
      text(480,525,'虚线为固定电刷与负载示意 · R='+num(p.resistanceR,2)+' Ω · '+(s.currentA>0?'电流由轴心向外缘':s.currentA<0?'电流由外缘向轴心':'I=0'));
      rule(542);
      row(570,'ℰ='+num(s.emfV)+'V · I='+num(s.currentA)+' A','τ='+num(s.emTorqueNm)+'N·m · P='+num(s.drivePowerW)+' W');
      row(600,'驱动功='+num(s.driveWorkJ)+' J · Q='+num(s.jouleHeatJ)+' J',disk?'盘面磁通 Φ='+num(s.fluxWb)+' Wb':'扫过磁通='+num(s.sweptFluxWb)+' Wb');
      text(480,634,'t='+num(s.t)+' s · '+(disk?'盘面磁通与扫过磁通不同':'扫过磁通不是闭合盘面磁通')+' · ⊙出纸面 / ⊗入纸面');
    }
    return {width,height,viewBox,title:'线框电磁感应 · 当前物理状态',primitives};
  },
  renderCanvas:(ctx,s,p,v,layers)=>{
    const m=createWorldMapper(v),paper=v.theme==='projector',ink=paper?'#0f172a':'#e2e8f0',muted=paper?'#475569':'#94a3b8',gold=paper?'#92400e':'#fbbf24',
      blue=paper?'#0369a1':'#38bdf8',rose=paper?'#be123c':'#fb7185',labels:CanvasLabel[]=[];
    const mark=wireTeachingMark(v.width,v.height),stroke=Math.max(1,.85*mark);
    const rodObstacles=[...(v.hostLabelObstacles??[])];
    const label=(id:string,x:number,y:number,text:string,color=ink,font='13px sans-serif')=>{const pt=m.toScreen(x,y);labels.push({id,x:pt.x,y:pt.y,text,color,font:font.replace(/(\d+(?:\.\d+)?)px/,(_,n)=>Math.round(Number(n)*mark)+'px')});};
    const line=(x1:number,y1:number,x2:number,y2:number,color:string,w=1.6,dash=false)=>{
      const a=m.toScreen(x1,y1),b=m.toScreen(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=w*stroke;ctx.setLineDash(dash?[5,4]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
    };
    const circle=(x:number,y:number,r:number,color:string,fill=false)=>{
      const pt=m.toScreen(x,y);ctx.beginPath();ctx.arc(pt.x,pt.y,Math.max(2*mark,m.len(r)),0,2*Math.PI);if(fill){ctx.fillStyle=color;ctx.fill();}else{ctx.strokeStyle=color;ctx.stroke();}
    };
    const arrow=(x1:number,y1:number,x2:number,y2:number,color:string)=>{
      const a=m.toScreen(x1,y1),b=m.toScreen(x2,y2),dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy);if(n<1e-7)return;
      line(x1,y1,x2,y2,color,2);const ux=dx/n,uy=dy/n,h=Math.min(9*stroke,n*.3);ctx.fillStyle=color;ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-h*ux+h*.45*uy,b.y-h*uy-h*.45*ux);ctx.lineTo(b.x-h*ux-h*.45*uy,b.y-h*uy+h*.45*ux);ctx.closePath();ctx.fill();
    };
    const L=p.loopSizeL,H=p.zoneHeightH;
    ctx.save();
    if(p.mode!=='wireframe-gravity-fall'){
      const c=m.toScreen(0,0),r=m.len(L);
      if(layers.has('fields')){
        const fieldColor=p.magneticB>=0?blue:rose;
        if(p.magneticB!==0)for(let ix=-2;ix<=2;ix++)for(let iy=-2;iy<=2;iy++){
          const x=ix*L*.48,y=iy*L*.48;if(x*x+y*y>L*L)continue;
          const q=m.toScreen(x,y);ctx.strokeStyle=fieldColor;ctx.fillStyle=fieldColor;ctx.lineWidth=1.1*stroke;
          ctx.beginPath();ctx.arc(q.x,q.y,5,0,Math.PI*2);ctx.stroke();
          if(p.magneticB>0){ctx.beginPath();ctx.arc(q.x,q.y,1.5,0,Math.PI*2);ctx.fill();}
          else{ctx.beginPath();ctx.moveTo(q.x-3,q.y-3);ctx.lineTo(q.x+3,q.y+3);ctx.moveTo(q.x+3,q.y-3);ctx.lineTo(q.x-3,q.y+3);ctx.stroke();}
        }
      }
      if(layers.has('conductor')){
        if(p.mode==='faraday-disk'){
          const grad=ctx.createRadialGradient(c.x-r*.4,c.y-r*.4,0,c.x,c.y,r);
          grad.addColorStop(0,paper?'#fde68a':'#fbd38d');grad.addColorStop(.5,paper?'#b45309':'#b46b25');grad.addColorStop(1,paper?'#92400e':'#4b2513');
          ctx.save();ctx.globalAlpha=.72;ctx.fillStyle=grad;ctx.strokeStyle=gold;ctx.lineWidth=2*stroke;ctx.beginPath();ctx.arc(c.x,c.y,r,0,Math.PI*2);ctx.fill();ctx.stroke();ctx.restore();
        }else{ctx.setLineDash([5,5]);ctx.lineWidth=1;circle(0,0,L,muted);ctx.setLineDash([]);}
        const x=L*Math.cos(s.angleRad),y=L*Math.sin(s.angleRad);
        ctx.save();if(!paper){ctx.shadowColor=gold;ctx.shadowBlur=8;}line(0,0,x,y,gold,5);ctx.restore();
        circle(0,0,L*.035,ink,true);circle(x,y,L*.04,ink,true);
        // Reserve the actual conductor stroke, not an oversized diagonal bounding box.
        // The length is a scalar readout; its position must not imply a separate conductor.
        const tip=m.toScreen(x,y),dx=tip.x-c.x,dy=tip.y-c.y;
        const n=Math.hypot(dx,dy),pad=2.5*stroke+3*mark;
        const parts=Math.max(1,Math.ceil(n/(8*mark)));
        for(let j=0;j<parts;j++){
          const a=j/parts,b=(j+1)/parts;
          rodObstacles.push({x:c.x+dx*(a+b)/2,y:c.y+dy*(a+b)/2,width:Math.abs(dx)*(b-a)+2*pad,height:Math.abs(dy)*(b-a)+2*pad});
        }
        // A dedicated scalar row outside the swept circle stays meaningful at every angle.
        // Scalar readouts are drawn in a separate screen-space band below.
        if(s.currentA!==0){const a=s.currentA>0?.2:.68,b=s.currentA>0?.68:.2;arrow(x*a,y*a,x*b,y*b,rose);}
        // A fixed brush/load loop is a circuit schematic; no rotating return wire is implied.
        const bx=1.38*L,by=.72*L;
        line(0,0,bx,0,muted,1,true);line(bx,0,bx,by,muted,1,true);line(bx,by,1.92*L,by,muted,1,true);
        line(1.92*L,by,1.92*L,-by,muted,1,true);line(1.92*L,-by,bx,-by,muted,1,true);line(bx,-by,L,0,muted,1,true);
        const a=m.toScreen(1.78*L,.18*L),b=m.toScreen(2.06*L,-.18*L);ctx.fillStyle=paper?'#f8fafc':'#1e293b';ctx.strokeStyle=muted;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);
        // Both scalar readouts share a dedicated band above the entire
        // apparatus, instead of touching a field marker or covering the load.
        const titleX=m.toX(.45*L),top=c.y-r;
        labels.push({id:'rod-L-load',x:titleX,y:top-13*mark,text:(p.mode==='faraday-disk'?'半径 L=':'杆长 L=')+L.toFixed(2)+' m · 负载 R='+p.resistanceR.toFixed(1)+'Ω（示意）',color:ink,font:Math.round(13*mark)+'px sans-serif'});
        labels.push({id:'rotation',x:titleX,y:top-37*mark,text:'恒速驱动 · ω='+p.omegaRadS.toFixed(2)+' rad/s',color:ink,font:'bold '+Math.round(14*mark)+'px sans-serif'});
        label('rotation-emf',0,-1.25*L,'ℰ='+s.emfV.toFixed(3)+' V · τ='+s.emTorqueNm.toFixed(3)+' N·m',gold);
        label('rotation-work',0,-1.5*L,'P驱动='+s.drivePowerW.toFixed(3)+' W',muted);
      }
      resolveAndDrawLabels(ctx,labels.map(l=>({...l,height:22*mark})),v.width,v.height,rodObstacles);ctx.restore();return;
    }
    const low=p.fieldProfile==='single-zone'?-H:-2*H,follow=s.centerY<low-2.5*L;
    if(layers.has('fields')&&!follow){
      const left=-1.5,right=1.5,parts=p.fieldProfile==='single-zone'?[[0,-H]]:p.fieldProfile==='linear-gradient'?[[0,-2*H]]:[[0,-H],[-H,-2*H]];
      for(let j=0;j<parts.length;j++){
        const [top,bottom]=parts[j]!,B=fieldAtWorldY((top!+bottom!)/2,p),color=B>=0?blue:rose;
        const a=m.toScreen(left,top!),b=m.toScreen(right,bottom!);
        const grad=ctx.createLinearGradient(0,a.y,0,b.y);grad.addColorStop(0,B===0?'rgba(148,163,184,.03)':paper?(B>0?'rgba(3,105,161,.09)':'rgba(190,18,60,.09)'):B>0?'rgba(56,189,248,.08)':'rgba(244,114,182,.08)');
        grad.addColorStop(1,B===0?'rgba(148,163,184,.03)':paper?(B>0?'rgba(3,105,161,.19)':'rgba(190,18,60,.19)'):B>0?'rgba(56,189,248,.18)':'rgba(244,114,182,.18)');
        ctx.fillStyle=grad;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);line(left,top!,right,top!,muted,1,true);line(left,bottom!,right,bottom!,muted,1,true);
        if(B!==0)for(let ix=0;ix<7;ix++)for(let iy=0;iy<(p.fieldProfile==='linear-gradient'?6:3);iy++){
          const x=left+(ix+.5)*(right-left)/7,y=top!+(bottom!-top!)*(iy+.5)/(p.fieldProfile==='linear-gradient'?6:3),pt=m.toScreen(x,y),sign=Math.sign(fieldAtWorldY(y,p));
          ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=1.1*stroke;ctx.beginPath();ctx.arc(pt.x,pt.y,4,0,Math.PI*2);ctx.stroke();
          if(sign>0){ctx.beginPath();ctx.arc(pt.x,pt.y,1.2,0,Math.PI*2);ctx.fill();}
          else if(sign<0){ctx.beginPath();ctx.moveTo(pt.x-2.5,pt.y-2.5);ctx.lineTo(pt.x+2.5,pt.y+2.5);ctx.moveTo(pt.x+2.5,pt.y-2.5);ctx.lineTo(pt.x-2.5,pt.y+2.5);ctx.stroke();}
        }
        // Place the zone-0 label in the lower glyph gap so the field-B scalar chip sits cleanly inside the upper zone without touching the falling loop.
        const labelY=top!+(bottom!-top!)*(p.fieldProfile==='linear-gradient'?.5:j===0?2/3:1/3);
        label('zone-'+j,-1.22,labelY,p.fieldProfile==='linear-gradient'?'B(y) · '+B.toFixed(2)+' T（中点）':'B='+B.toFixed(2)+' T',color);
      }
    }
    if(layers.has('conductor')){
      const cy=s.centerY,half=L/2;
      ctx.save();ctx.lineWidth=3.6*stroke;if(!paper){ctx.shadowColor=gold;ctx.shadowBlur=9;}
      if(p.loopShape==='circle')circle(0,cy,half,gold);
      else {const pts=outline(cy,L,p.loopShape);ctx.strokeStyle=gold;ctx.beginPath();pts.forEach((q,i)=>{const pt=m.toScreen(q.x,q.y);if(i===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);});ctx.stroke();}
      ctx.restore();
      circle(0,cy,.025,ink,true);
      if(s.currentA!==0){
        const dir=Math.sign(s.currentA);
        if(p.loopShape==='square')arrow(-half,cy+half*.35*dir,-half,cy-half*.35*dir,rose);
        else if(p.loopShape==='triangle'){
          const a=dir>0?.38:.72,b=dir>0?.72:.38;
          arrow(-half*a,cy+half-L*a,-half*b,cy+half-L*b,rose);
        }else{
          const a=Math.PI-.32*dir,b=Math.PI+.32*dir;
          arrow(half*Math.cos(a),cy+half*Math.sin(a),half*Math.cos(b),cy+half*Math.sin(b),rose);
        }
      }
      if(s.vy!==0)arrow(half+.16,cy,half+.16,cy+Math.sign(s.vy)*half*.72,blue);
      // Readouts report the same frame but are not spatial annotations on
      // the conductor. Place them outside the actual field/loop envelope,
      // not in the region that the conductor crosses during the motion.
      const bounds=wireDiagramBounds(s,p),top=m.toY(bounds.maxY),bottom=m.toY(bounds.minY),mid=(m.toX(bounds.minX)+m.toX(bounds.maxX))/2;
      const readout=(id:string,y:number,text:string,color:string)=>labels.push({id,x:mid,y,text,color,font:Math.round(13*mark)+'px sans-serif',height:22*mark});
      readout('loop-y',top-16*mark,'y='+cy.toFixed(3)+' m · vᵧ='+s.vy.toFixed(3)+' m/s',ink);
      readout('loop-emf',bottom+16*mark,'Φ='+s.fluxWb.toFixed(3)+' Wb · ℰ='+s.emfV.toFixed(3)+' V',gold);
      if(follow)label('off-field',0,cy+L,'磁区已在上方 · 实际 y 连续推进',muted);
      // Keep field annotations out of the moving loop and its velocity
      // arrow; the physical line, centre and arrows are never relocated.
      const a=m.toScreen(-half,cy+half),b=m.toScreen(half+.16,cy-half),pad=5*mark;
      rodObstacles.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:b.x-a.x+2*pad,height:b.y-a.y+2*pad});
    }
    resolveAndDrawLabels(ctx,labels.map(l=>({...l,height:22*mark})),v.width,v.height,rodObstacles);ctx.restore();
  },
  formatFormulas:(s,p)=>p.mode==='wireframe-gravity-fall'?[
    {id:'wireframe-emf',label:'平动磁通梯度与感应电动势',latex:'\\begin{gathered}G=d\\Phi/dy\\\\\\mathcal E=-Gv\\\\I=\\mathcal E/R\\end{gathered}',substitutedLatex:'\\begin{gathered}\\Phi='+s.fluxWb.toFixed(3)+'\\,\\mathrm{Wb}\\\\\\mathcal E='+s.emfV.toFixed(3)+'\\,\\mathrm V\\end{gathered}'},
    {id:'wire-force',label:'安培力机械功率为负',latex:'\\begin{gathered}F_y=GI\\\\F_y=-G^2v/R\\\\F_yv=-I^2R\\end{gathered}',substitutedLatex:'F_y='+s.ampereForceN.toFixed(3)+'\\,\\mathrm N'}
  ]:[
    {id:'rot-emf',label:'轴心到外缘运动电动势',latex:'\\begin{gathered}\\mathcal E=\\frac12 B\\omega L^2\\\\I=\\mathcal E/R\\end{gathered}',substitutedLatex:'\\mathcal E='+s.emfV.toFixed(3)+'\\,\\mathrm V'},
    {id:'rot-power',label:'恒速外部驱动与制动力矩',latex:'\\begin{aligned}\\tau&=-\\frac12 BIL^2\\\\P_{\\rm drive}&=-\\tau\\omega\\\\&=I^2R\\end{aligned}',substitutedLatex:'\\begin{aligned}\\tau&='+s.emTorqueNm.toFixed(3)+'\\\\&\\,\\mathrm{N\\cdot m}\\\\P&='+s.drivePowerW.toFixed(3)+'\\\\&\\,\\mathrm W\\end{aligned}'},
    ...(p.mode==='faraday-disk'?[{id:'disk-flux',label:'盘面实际磁通不变',latex:'\\Phi_{\\rm disk}=B\\pi L^2',substitutedLatex:'\\Phi='+s.fluxWb.toFixed(3)+'\\,\\mathrm{Wb}'}]:[])
  ]
}), {liveFormulas,fitWireViewport,wireBoundsFit,wireDiagramBounds});

export default emWireframeRotationPlugin;
