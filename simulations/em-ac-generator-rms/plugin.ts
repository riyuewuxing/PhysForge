import { createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, classroomMarkScale, type CanvasLabel, type DiagramPrimitive, type ForceVectorItem, type ParamFieldSpec, type Viewport } from '@physforge/sim-sdk';
import { acGeneratorPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  evalWaveformVoltage,
  isGeneratorLoad,
  sourceCurrent,
  stepAcGeneratorRms,
  type AcGeneratorParams,
  type AcGeneratorState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<AcGeneratorParams>[] = [
  {
    key: 'waveform',
    kind: 'select',
    label: '波形类型',
    defaultValue: 'sine',
    options: [
      { value: 'sine', label: '标准正弦交流电 (Um/√2)' },
      { value: 'half-wave', label: '半波整流波 (Um/2)' },
      { value: 'full-wave', label: '全波整流波 (Um/√2)' },
      { value: 'duty-square', label: '占空比方波 (Um√D)' },
      { value: 'sawtooth', label: '锯齿波 (Um/√3)' },
      { value: 'dc-plus-sine', label: '直流偏置叠加正弦波' }
    ]
  },
  { key: 'turnsN', kind: 'number', label: '线圈匝数 N', unit: '匝', min: 1, max: 30, step: 1, defaultValue: 10 },
  { key: 'magneticB', kind: 'number', label: '磁感应强度 B', unit: 'T', min: 0, max: 2, step: 0.1, defaultValue: 0.5 },
  { key: 'coilAreaS', kind: 'number', label: '线圈面积 S', unit: 'm²', min: 0.05, max: 0.5, step: 0.05, defaultValue: 0.2 },
  { key: 'freqHz', kind: 'number', label: '旋转频率 f', unit: 'Hz', min: 0, max: 5, step: 0.5, defaultValue: 2 },
  { key: 'loadR', kind: 'number', label: '等效负载电阻 R', unit: 'Ω', min: 2, max: 30, step: 2, defaultValue: 10 },
  { key: 'dutyCycleD', kind: 'number', label: '方波占空比 D', unit: '', min: 0, max: 1, step: 0.05, defaultValue: 0.5 },
  { key: 'dcOffsetV', kind: 'number', label: '直流偏置电压 Udc', unit: 'V', min: 0, max: 20, step: 2, defaultValue: 0 }
];


type Point={x:number;y:number};
type WavePoint={phase:number;voltage:number};
type GeneratorLayout={
  portrait?:boolean;
  centerX:number;centerY:number;graph:{left:number;right:number};
  voltageCenter:number;voltageHalf:number;powerBase:number;powerHeight:number;railY:number;
  titleY:number;voltageY:number;powerY:number;phaseTickY:number;phaseAxisY:number;
};
const centerX=-1.45, cameraSin=.4, cameraCos=Math.sqrt(1-cameraSin**2);
const graph=(p:AcGeneratorParams,layout?:GeneratorLayout)=>layout?.graph??(isGeneratorLoad(p)?{left:.08,right:2.48}:{left:-2.25,right:2.25});
const voltageCenter=.49,voltageHalf=.36,powerBase=-.78,powerHeight=.47,railY=-1.12;
function generatorLayout(p:AcGeneratorParams,width:number,height:number):GeneratorLayout{
  const portrait=width/Math.max(1,height)<.82||(width<=500&&height>=.8*width);
  if(!portrait)return {centerX,centerY:0,graph:graph(p),
    voltageCenter,voltageHalf,powerBase,powerHeight,railY,titleY:1.28,voltageY:1.02,powerY:-.12,phaseTickY:-.94,phaseAxisY:p.waveform==='duty-square'?-1.33:-1.08};
  if(isGeneratorLoad(p))return {portrait:true,centerX,centerY:0,
    // Keep the actual winding anchor fixed for physical force overlays.
    // The source readouts share its top row; both graphs get a full-width lane.
    graph:{left:-2.35,right:2.35},voltageCenter:-2.13,voltageHalf:.44,powerBase:-3.94,powerHeight:.64,railY,
    titleY:-1.00,voltageY:-1.40,powerY:-2.98,phaseTickY:-4.23,phaseAxisY:-4.55};
  return {portrait:true,centerX,centerY:0,graph:graph(p),
    voltageCenter:1.12,voltageHalf:.65,powerBase:-.62,powerHeight:.54,railY,
    titleY:2.38,voltageY:2.05,powerY:.20,phaseTickY:p.waveform==='duty-square'?-1.39:-.90,
    phaseAxisY:p.waveform==='duty-square'?-1.70:-1.23};
}
// Physical source cards use e=0 only at the actual neutral phase (roundoff tolerance).
const classroomNeutralPhase=(s:AcGeneratorState,p:AcGeneratorParams)=>isGeneratorLoad(p)&&p.magneticB>0&&Math.abs(Math.sin(s.angleRad))<1e-10;
const classroomEmfText=(s:AcGeneratorState,p:AcGeneratorParams)=>(classroomNeutralPhase(s,p)?0:s.sourceEmfV).toFixed(2);
const phaseX=(p:AcGeneratorParams,f:number,layout?:GeneratorLayout)=>{const g=graph(p,layout);return g.left+(g.right-g.left)*f;};
const uScale=(s:AcGeneratorState)=>Math.max(1,s.loadPeakAbsV);
const pScale=(s:AcGeneratorState,p:AcGeneratorParams)=>Math.max(.1,uScale(s)**2/Math.max(.1,p.loadR));
const uPoint=(w:WavePoint,s:AcGeneratorState,p:AcGeneratorParams,layout?:GeneratorLayout):Point=>({x:phaseX(p,w.phase,layout),y:(layout?.voltageCenter??voltageCenter)+(layout?.voltageHalf??voltageHalf)*w.voltage/uScale(s)});
const pPoint=(w:WavePoint,s:AcGeneratorState,p:AcGeneratorParams,layout?:GeneratorLayout):Point=>({x:phaseX(p,w.phase,layout),y:(layout?.powerBase??powerBase)+(layout?.powerHeight??powerHeight)*w.voltage**2/(Math.max(.1,p.loadR)*pScale(s,p))});

/** A one-period graph with explicit one-sided endpoints, never a diagonal across an ideal jump. */
export function waveformSegments(s:AcGeneratorState,p:AcGeneratorParams):WavePoint[][]{
  const a=s.uPeakV;
  if(p.waveform==='duty-square'){
    const d=Math.max(0,Math.min(1,p.dutyCycleD));
    return [...(d>0?[[{phase:0,voltage:a},{phase:d,voltage:a}]]:[]),
      ...(d<1?[[{phase:d,voltage:0},{phase:1,voltage:0}]]:[])];
  }
  const breaks=p.waveform==='half-wave'||p.waveform==='full-wave'?[0,.5,1]:[0,1];
  return breaks.slice(0,-1).map((lo,i)=>{
    const hi=breaks[i+1]!;
    return Array.from({length:81},(_,j)=>{
      const f=lo+(hi-lo)*j/80;
      const voltage=p.waveform==='sawtooth'?a*(2*f-1):evalWaveformVoltage(f,a,p);
      return {phase:f,voltage};
    });
  });
}
function coilGeometry(s:AcGeneratorState,cx=centerX,cy=0){
  // B along +x, coil normal (cosθ,0,sinθ), horizontal side (-sinθ,0,cosθ).
  // Orthographic oblique camera horizontal axis (cosα,0,sinα); vertical axis +y.
  const h=.55*(-Math.sin(s.angleRad)*cameraCos+Math.cos(s.angleRad)*cameraSin);
  return {a:{x:cx-h,y:cy},b:{x:cx+h,y:cy},corners:[
    {x:cx-h,y:cy+.52},{x:cx+h,y:cy+.52},{x:cx+h,y:cy-.52},{x:cx-h,y:cy-.52}
  ]};
}
export interface GeneratorSafeRect{left:number;right:number;top:number;bottom:number}
export function generatorDiagramBounds(p:AcGeneratorParams,portrait=false){
  if(portrait&&isGeneratorLoad(p))return {minX:-2.6,maxX:2.9,minY:-4.80,maxY:.90};
  if(portrait)return {minX:-2.35,maxX:2.35,minY:-1.95,maxY:2.64};
  return {minX:isGeneratorLoad(p)?-2.55:-2.43,maxX:2.6,minY:p.waveform==='duty-square'?-1.35:-1.2,maxY:1.18};
}
export function fitGeneratorViewport(p:AcGeneratorParams,v:Viewport,safe:GeneratorSafeRect):Viewport|null{
  const w=safe.right-safe.left,h=safe.bottom-safe.top,b=generatorDiagramBounds(p,v.width/Math.max(1,v.height)<.82||(v.width<=500&&v.height>=.8*v.width));
  if(w<170||h<140)return null;
  const ppm=Math.min((w-54)/(b.maxX-b.minX),(h-44)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=0)return null;
  return {...v,scale:ppm/(.24*Math.min(v.width,v.height)),
    offsetX:(safe.left+safe.right)/2-(b.minX+b.maxX)*ppm/2-.45*v.width,
    offsetY:(safe.top+safe.bottom)/2+(b.minY+b.maxY)*ppm/2-.5*v.height};
}
export function generatorBoundsFit(p:AcGeneratorParams,v:Viewport,safe:GeneratorSafeRect){
  const b=generatorDiagramBounds(p,v.width/Math.max(1,v.height)<.82||(v.width<=500&&v.height>=.8*v.width)),m=createWorldMapper(v);
  return m.toX(b.minX)>=safe.left+12&&m.toX(b.maxX)<=safe.right-12&&m.toY(b.maxY)>=safe.top+10&&m.toY(b.minY)<=safe.bottom-10;
}
function initialView(p:AcGeneratorParams,v:{width:number;height:number}){
  const full={...v,dpr:1,scale:1,offsetX:0,offsetY:0};
  const q=fitGeneratorViewport(p,full,{left:26,right:v.width-26,top:24,bottom:v.height-24})??full;
  return {scale:q.scale,offsetRatioX:q.offsetX/v.width,offsetRatioY:q.offsetY/v.height};
}

// A pure resistive load, NOT a coil gesture. The waveform's own voltage
// scale remains fixed when the dissipated power changes. The 15 legal
// rheostat values occupy equal distances on this separate lower scale.
function resistiveLoadRail(p:AcGeneratorParams,l:GeneratorLayout){
  const span=l.graph.right-l.graph.left;
  const left=l.graph.left+.565*span,right=l.graph.left+.985*span;
  return {left,right,y:l.phaseAxisY,x:left+(right-left)*(p.loadR-2)/28};
}
export function dutyRailVisible(p:AcGeneratorParams,layers:ReadonlySet<string>):boolean{
  return p.waveform==='duty-square'&&layers.has('powerFill');
}
export function dutyCycleFromRailX(x:number,left:number,right:number,current:number):number{
  if(!Number.isFinite(x)||!Number.isFinite(left)||!Number.isFinite(right)||right<=left)return current;
  const ratio=Math.max(0,Math.min(1,(x-left)/(right-left)));
  return Number((Math.round(20*ratio)/20).toFixed(2));
}
const isClassroomVoltageScale=(p:AcGeneratorParams):boolean=>p.turnsN===10&&p.magneticB===.5&&p.coilAreaS===.2&&p.freqHz===2&&
      ((p.waveform==='duty-square'&&p.dcOffsetV===0)||(p.waveform==='dc-plus-sine'&&p.dcOffsetV===10&&p.dutyCycleD===.5)||
       (p.waveform==='sawtooth'&&p.dcOffsetV===0&&p.dutyCycleD===.5));
const isStockSyntheticClassroom=(p:AcGeneratorParams):boolean=>p.loadR===10&&isClassroomVoltageScale(p);
const waveName:Record<AcGeneratorParams['waveform'],string>={
  sine:'正弦交流', 'half-wave':'理想半波整流','full-wave':'理想全波整流',
  'duty-square':'独立脉冲波','sawtooth':'独立锯齿波','dc-plus-sine':'独立 DC + AC 波'
};
export const emAcGeneratorRmsPlugin=Object.assign(defineSimulationPlugin<AcGeneratorParams,AcGeneratorState>({
  meta:{id:'em-ac-generator-rms',title:'交流电产生与有效值削峰填谷推导 (E07)',
    textbookRef:'人教版 选择性必修二 第三章 第1–2节',
    curriculumTags:['物理观念','科学思维','科学探究'],difficulty:'高三一轮',version:'2.0.0'},
  defaultView:{minScale:.0001,scale:(p,v)=>initialView(p,v).scale,
    offsetRatioX:(p,v)=>initialView(p,v).offsetRatioX,offsetRatioY:(p,v)=>initialView(p,v).offsetRatioY},
  paramSchema,presets:acGeneratorPresets,
  getParamFields:p=>paramSchema.filter(f=>f.key==='dutyCycleD'?p.waveform==='duty-square':f.key==='dcOffsetV'?p.waveform==='dc-plus-sine':true),
  engine:{createInitialState,step:stepAcGeneratorRms,computeObservables,checkInvariants},
  getForceVectors:(s,p,layers):ForceVectorItem[]=>{
    if(!isGeneratorLoad(p)||(layers&&!layers.has('coil3d')))return [];
    const g=coilGeometry(s),F=p.turnsN*p.magneticB*sourceCurrent(s,p)*Math.sqrt(Math.max(0,p.coilAreaS));
    return [
      {id:'ampere-force-a',label:'F_A 投影',origin:g.a,force:{x:-F*cameraSin,y:0},color:'#f472b6',category:'magnetic',unit:'N'},
      {id:'ampere-force-b',label:'F_B 投影',origin:g.b,force:{x:F*cameraSin,y:0},color:'#38bdf8',category:'magnetic',unit:'N'}
    ];
  },
  referenceFrames:[{id:'coil-frame',label:'线圈中心参考系（仅平动原点）',
    getOrigin:(_s,p)=>({x:isGeneratorLoad(p)?centerX:0,y:0}),getVelocity:()=>({x:0,y:0})}],
  layers:[{id:'coil3d',label:'2.5D 发电机（正弦/理想整流）',defaultVisible:true},
    {id:'powerFill',label:'实际电压/功率与等面积平均功率',defaultVisible:true}],
  telemetryChannels:[
    {key:'uInstV',label:'负载瞬时电压 u(t)',unit:'V',color:'#38bdf8'},
    {key:'uRmsV',label:'负载有效值 Urms',unit:'V',color:'#fbbf24'},
    {key:'pInstW',label:'瞬时热功率 p(t)',unit:'W',color:'#f472b6'},
    {key:'pAvgW',label:'平均热功率 Pavg',unit:'W',color:'#fb923c'},
    {key:'jouleHeatJ',label:'累计焦耳热 Q',unit:'J',color:'#4ade80'},
    {key:'currentA',label:'负载电流 i(t)',unit:'A',color:'#a78bfa'},
    {key:'sourceEmfV',label:'参考线圈源电动势 e',unit:'V',color:'#60a5fa'},
    {key:'fluxWb',label:'参考单匝磁通 Φ',unit:'Wb',color:'#4ade80'}
  ],
  getDirectScalarGroups:(p,viewport)=>{
    if(isGeneratorLoad(p))return [{
      id:'generator-source',label:'发电机输入',keys:['turnsN','magneticB','coilAreaS','freqHz'],
      position:{x:centerX,y:0},requiredLayer:'coil3d'
    }];
    if(p.waveform!=='dc-plus-sine')return [];
    const l=generatorLayout(p,viewport?.width??1200,viewport?.height??800);
    // The DC term is a synthetic chart offset. It is not a physical coil input.
    return [{id:'generator-synthetic-offset',label:'合成直流偏置',keys:['dcOffsetV'],
      position:{x:l.graph.right*.50,y:l.voltageCenter+l.voltageHalf+.15},requiredLayer:'powerFill'}];
  },
  getControlHandles:(s,p,viewport)=>{
    // Duty changes alter the source law and accumulated Q. Only expose the
    // rail before time advances; the host applies this input from the x phase axis.
    if(s.t!==0)return [];
    if(p.waveform==='sawtooth'){
      const g=resistiveLoadRail(p,generatorLayout(p,viewport?.width??1200,viewport?.height??800));
      return [{id:'resistive-load',label:'负载 R='+p.loadR+' Ω',position:{x:g.x,y:g.y},
        handleKind:'point',color:'#fbbf24',requiredLayer:'powerFill',showWhenIdle:false,
        onDrag:wp=>({loadR:Number.isFinite(wp.x)?2+2*Math.round(14*Math.max(0,Math.min(1,(wp.x-g.left)/(g.right-g.left)))):p.loadR})}];
    }
    if(p.waveform!=='duty-square')return [];
    const layout=viewport?generatorLayout(p,viewport.width,viewport.height):undefined;
    const g=graph(p,layout);
    return [{id:'duty-cycle',label:'D='+Math.round(p.dutyCycleD*100)+'%',
      position:{x:phaseX(p,p.dutyCycleD,layout),y:layout?.railY??railY},handleKind:'point',color:'#fbbf24',
      requiredLayer:'powerFill',showWhenIdle:false,
      onDrag:wp=>({dutyCycleD:dutyCycleFromRailX(wp.x,g.left,g.right,p.dutyCycleD)})}];
  },
  sceneSerializer:{exportScene:(_s,p)=>({schemaVersion:'2.0',modelId:'em-ac-generator-rms',title:'交流电与有效值推导',params:p}),
    importScene:dsl=>dsl.params as Partial<AcGeneratorParams>},
  exportDiagramIR:(s,p)=>{
    const g=graph(p),primitives:DiagramPrimitive[]=[
      {kind:'line',x1:g.left,y1:voltageCenter,x2:g.right,y2:voltageCenter},
      {kind:'line',x1:g.left,y1:powerBase,x2:g.right,y2:powerBase},
      {kind:'line',x1:g.left,y1:powerBase+powerHeight*s.pAvgW/pScale(s,p),x2:g.right,y2:powerBase+powerHeight*s.pAvgW/pScale(s,p),dashed:true},
      {kind:'text',x:(g.left+g.right)/2,y:1.08,text:waveName[p.waveform]+(p.waveform==='half-wave'?' · u = max(0, e) · u/V':' · u/V'),align:'middle'},
      {kind:'text',x:(g.left+g.right)/2,y:-.12,text:'p/W · 虚线平均功率',align:'middle'},
      {kind:'mathLabel',x:g.left,y:.95,text:isGeneratorLoad(p)||isStockSyntheticClassroom(p)?'Uᵣₘₛ = '+s.uRmsV.toFixed(2)+' V':'U_{\\rm rms}='+s.uRmsV.toFixed(2)+'\\,\\mathrm V'},
      {kind:'text',x:g.right,y:-.95,text:p.freqHz>0?'t/T = 1':'静止恒值',align:'end'}
    ];
    for(const seg of waveformSegments(s,p)){
      primitives.push({kind:'polyline',points:seg.map(w=>uPoint(w,s,p))},
        {kind:'polyline',points:seg.map(w=>pPoint(w,s,p))});
    }
    if(isGeneratorLoad(p)){
      const c=coilGeometry(s);primitives.push({kind:'polyline',points:[...c.corners,c.corners[0]!]},
        {kind:'arrow',x1:-2.22,y1:.77,x2:-.65,y2:.77},{kind:'text',x:centerX,y:.97,text:'B →（斜投影）',align:'middle'},
        {kind:'text',x:centerX,y:-.78,text:'源 e = '+s.sourceEmfV.toFixed(2)+' V',align:'middle'});
    }
    return {width:900,height:520,viewBox:generatorDiagramBounds(p),title:'负载电压与热功率 · '+waveName[p.waveform],primitives};
  },
  renderCanvas:(ctx,s,p,v,layers)=>{
    const layout=generatorLayout(p,v.width,v.height),m=createWorldMapper(v),paper=v.theme==='projector',ink=paper?'#0f172a':'#e2e8f0',muted=paper?'#475569':'#94a3b8',
      blue=paper?'#0369a1':'#38bdf8',gold=paper?'#92400e':'#fbbf24',rose=paper?'#be123c':'#f472b6',labels:CanvasLabel[]=[];
    // Scale CSS ink for signed generator stock and exact synthetic classroom controls without changing graph geometry.
    const stockSyntheticInk=isStockSyntheticClassroom(p);
    // R changes only dissipated power. Preserve the classroom size while
    // dragging it, not on an arbitrary frequency/amplitude calibration.
    const classroomScale=stockSyntheticInk||(p.waveform==='sawtooth'&&isClassroomVoltageScale(p));
    const calculatedBoost=isGeneratorLoad(p)||classroomScale?Math.round(16*(classroomMarkScale(v.width,v.height)-1)):0;
    // The inner canvas of the real UHD classroom is shorter than the screen.
    // Keep its last three synthetic axis marks at 20 CSS px while leaving
    // compact and all other modes at their measured base typography.
    const classroomBoost=classroomScale&&v.width>=3400&&v.height>=1500?Math.max(9,calculatedBoost):calculatedBoost;
    const label=(id:string,x:number,y:number,text:string,color=ink,font='13px sans-serif')=>{
      const q=m.toScreen(x,y),readable=font.replace(/([0-9]+)px/,(_m,n)=>String(Number(n)+classroomBoost)+'px');
      if(layout.portrait){
        // Fixed semantic slots, not unconstrained movement across wave traces.
        ctx.font=readable;ctx.textAlign='center';ctx.textBaseline='alphabetic';ctx.fillStyle=color;
        const mt=ctx.measureText(text);
        ctx.fillText(text,q.x,q.y+(mt.actualBoundingBoxAscent-mt.actualBoundingBoxDescent)/2);
      }else labels.push({id,x:q.x,y:q.y,text,color,font:readable});
    };
    const path=(points:Point[],close=false)=>{if(!points.length)return;const first=m.toScreen(points[0]!.x,points[0]!.y);ctx.beginPath();ctx.moveTo(first.x,first.y);
      for(const w of points.slice(1)){const q=m.toScreen(w.x,w.y);ctx.lineTo(q.x,q.y);}if(close)ctx.closePath();};
    const line=(points:Point[],c:string,width=1.4)=>{ctx.strokeStyle=c;ctx.lineWidth=width;path(points);ctx.stroke();};
    const rect=(x:number,y:number,w:number,h:number,c:string)=>{const a=m.toScreen(x,y+h),b=m.toScreen(x+w,y);ctx.fillStyle=c;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);};
    ctx.save();
    if(layers.has('coil3d')&&isGeneratorLoad(p)){
      for(const [dx,c,name] of [[-.89,'#fb7185','N'],[.65,'#38bdf8','S']] as const){
        const x=layout.centerX+dx,y=layout.centerY,a=m.toScreen(x,y+.64),b=m.toScreen(x+.28,y-.64);
        const g=ctx.createLinearGradient(a.x,a.y,b.x,b.y);g.addColorStop(0,paper?'#e2e8f0':c);g.addColorStop(.42,paper?'#cbd5e1':'#334155');g.addColorStop(1,paper?'#94a3b8':'#0f172a');
        ctx.fillStyle=g;ctx.fillRect(a.x,a.y,b.x-a.x,b.y-a.y);
        label('pole-'+name,x+.14,y,name,ink,'bold 15px sans-serif');
      }
      for(const dy of [-.64,.72]){
        const y=layout.centerY+dy;
        line([{x:layout.centerX-.57,y},{x:layout.centerX+.61,y}],blue,1.4);
        line([{x:layout.centerX+.51,y:y+.05},{x:layout.centerX+.61,y},{x:layout.centerX+.51,y:y-.05}],blue,1.4);
      }
      line([{x:layout.centerX,y:layout.centerY-.66},{x:layout.centerX,y:layout.centerY+.71}],muted,1.4);
      const c=coilGeometry(s,layout.centerX,layout.centerY);path(c.corners,true);ctx.strokeStyle=paper?'#92400e':'#f59e0b';ctx.lineWidth=5;ctx.stroke();
      path(c.corners,true);ctx.strokeStyle=paper?'#78350f':'#fde68a';ctx.lineWidth=1.8;ctx.stroke();
      label('generator-field',layout.portrait?1.38:layout.centerX,layout.portrait?0:layout.centerY+.92,'B →  ·  线圈斜投影',blue);
      label('generator-source',layout.portrait?1.38:layout.centerX,layout.portrait?-.48:layout.centerY-.79,'源 e = '+classroomEmfText(s,p)+' V',gold);
      const phaseReading='θ='+(s.referencePhase*360).toFixed(0)+'° · Φ='+s.fluxWb.toFixed(3)+' Wb';
      const exact=classroomNeutralPhase(s,p);
      const plane=isGeneratorLoad(p)
        ?p.magneticB===0?'无磁场 · Φ=0，e=0'
          :exact?'中性面 · 线圈平面 ⟂ B · e=0'
            :s.atNeutralPlane?'近中性面 · |Φ|≈BS · e≈0':phaseReading
        :s.atNeutralPlane?'中性面附近 · |Φ| 最大、e≈0':phaseReading;
      label('generator-plane',layout.portrait?1.38:layout.centerX,layout.portrait?.56:layout.centerY+1.14,plane,s.atNeutralPlane?gold:muted);
    }
    if(layers.has('powerFill')){
      const g=graph(p,layout),mid=(g.left+g.right)/2,us=uScale(s),ps=pScale(s,p);
      const avgY=layout.powerBase+layout.powerHeight*s.pAvgW/ps;
      rect(g.left,layout.powerBase,g.right-g.left,avgY-layout.powerBase,paper?'rgba(180,110,0,.12)':'rgba(251,191,36,.12)');
      for(const segment of waveformSegments(s,p)){
        const pp=segment.map(w=>pPoint(w,s,p,layout));
        path([{x:pp[0]!.x,y:layout.powerBase},...pp,{x:pp.at(-1)!.x,y:layout.powerBase}],true);
        ctx.fillStyle=paper?'rgba(190,18,60,.13)':'rgba(244,114,182,.17)';ctx.fill();
        line(segment.map(w=>uPoint(w,s,p,layout)),blue,2.3);line(pp,rose,2.3);
      }
      line([{x:g.left,y:layout.voltageCenter},{x:g.right,y:layout.voltageCenter}],muted);
      line([{x:g.left,y:layout.voltageCenter-layout.voltageHalf},{x:g.left,y:layout.voltageCenter+layout.voltageHalf}],muted);
      line([{x:g.left,y:layout.powerBase},{x:g.right,y:layout.powerBase}],muted);
      line([{x:g.left,y:layout.powerBase},{x:g.left,y:layout.powerBase+layout.powerHeight}],muted);
      ctx.setLineDash([5,4]);line([{x:g.left,y:avgY},{x:g.right,y:avgY}],gold,1.8);ctx.setLineDash([]);
      const x=phaseX(p,s.referencePhase,layout),up=uPoint({phase:s.referencePhase,voltage:s.uInstV},s,p,layout),pp=pPoint({phase:s.referencePhase,voltage:s.uInstV},s,p,layout);
      ctx.setLineDash([3,4]);
      if(layout.portrait){
        line([{x,y:layout.powerBase},{x,y:layout.powerBase+layout.powerHeight}],muted);
        line([{x,y:layout.voltageCenter-layout.voltageHalf},{x,y:layout.voltageCenter+layout.voltageHalf}],muted);
      }else line([{x,y:layout.powerBase},{x,y:layout.voltageCenter+layout.voltageHalf}],muted);
      ctx.setLineDash([]);
      for(const [q,c] of [[up,blue],[pp,rose]] as const){const pt=m.toScreen(q.x,q.y);ctx.fillStyle=c;ctx.beginPath();ctx.arc(pt.x,pt.y,4,0,2*Math.PI);ctx.fill();}
      label('wave-title',mid,layout.titleY,waveName[p.waveform]+(isGeneratorLoad(p)?' · 负载':' · 幅值按 NBSω 标定'),ink,'bold 14px sans-serif');
      const rectified=p.waveform==='half-wave'||p.waveform==='full-wave';
      const amplitude=Math.abs(s.uPeakV);
      const voltageRange=rectified?'0–'+s.loadPeakAbsV.toFixed(1):
        stockSyntheticInk&&p.waveform==='duty-square'?(p.dutyCycleD<=0?'0':p.dutyCycleD>=1?amplitude.toFixed(1):'0–'+amplitude.toFixed(1)):
        stockSyntheticInk&&p.waveform==='dc-plus-sine'?(p.dcOffsetV-amplitude).toFixed(1).replace('-','−')+' 至 '+(p.dcOffsetV+amplitude).toFixed(1):
        '±'+us.toFixed(1);
      label('wave-voltage',mid,layout.voltageY,'u / V · '+voltageRange+' · Urms='+s.uRmsV.toFixed(2),blue);
      const powerPeak=p.waveform==='half-wave'?s.loadPeakAbsV**2/Math.max(.1,p.loadR):ps;
      label('wave-power',mid,layout.powerY,'p / W · 0–'+powerPeak.toFixed(1)+' · Pavg='+s.pAvgW.toFixed(2),rose);
      for(const f of [0,.5,1])label('phase-'+f,phaseX(p,f,layout),layout.phaseTickY,f===0?'0':f===.5?'½':'1',muted,'11px sans-serif');
      const phaseCaption=p.freqHz>0?'t/T · '+(rectified?'源 ':'')+'T='+(1/p.freqHz).toFixed(2)+' s'+
        (s.uPeakV>0?(p.waveform==='half-wave'?' · Tᵤ=T':p.waveform==='full-wave'?' · Tᵤ='+(1/(2*p.freqHz)).toFixed(2)+' s':''):''):'f=0 · 无有限周期';
      if(p.waveform==='sawtooth'){
        const a=resistiveLoadRail(p,layout),span=g.right-g.left;
        label('phase-axis',g.left+.135*span,layout.phaseAxisY,phaseCaption,muted,'11px sans-serif');
        label('load',g.left+.405*span,a.y,'R='+p.loadR+' Ω',gold,'bold 11px sans-serif');
        line([{x:a.left,y:a.y},{x:a.right,y:a.y}],gold,2);
        for(let n=0;n<=14;n++){
          const x=a.left+(a.right-a.left)*n/14,h=n%7===0?.032:.014;
          line([{x,y:a.y-h},{x,y:a.y+h}],gold);
        }
        const point=m.toScreen(a.x,a.y);
        ctx.fillStyle=gold;ctx.beginPath();ctx.arc(point.x,point.y,Math.max(5,5*classroomMarkScale(v.width,v.height)),0,Math.PI*2);ctx.fill();
      }else label('phase-axis',mid,layout.phaseAxisY,phaseCaption,muted,'11px sans-serif');
    }
    if(dutyRailVisible(p,layers)){
      const g=graph(p,layout);line([{x:g.left,y:layout.railY},{x:g.right,y:layout.railY}],gold,2);
      for(const f of [0,.25,.5,.75,1]){const x=phaseX(p,f,layout);line([{x,y:layout.railY-.035},{x,y:layout.railY+.035}],gold);}
      const x=phaseX(p,p.dutyCycleD,layout),q=m.toScreen(x,layout.railY);ctx.fillStyle=gold;ctx.beginPath();ctx.arc(q.x,q.y,4.5,0,2*Math.PI);ctx.fill();
      // The host opens a pointer tooltip immediately to the right of the
      // actual knob. Reserve its leading edge without moving the hit target.
      const railLabelX=x-14*classroomMarkScale(v.width,v.height)/Math.max(1,m.len(1));
      label('duty-rail',railLabelX,layout.railY+(layout.portrait?.24:.1),'D='+Math.round(100*p.dutyCycleD)+'%',gold);
    }
    resolveAndDrawLabels(ctx,labels,v.width,v.height);ctx.restore();
  },
  formatFormulas:(s,p)=>[
    {id:'ac-rms-eq',label:p.waveform==='sine'&&p.magneticB>0?'θ：从 B 到线圈法线的有向角'
       :p.waveform==='full-wave'?'理想全波整流 · T 为源参考周期'
         :p.waveform==='half-wave'?'理想半波整流 · 正半导通、负半截止':isGeneratorLoad(p)?'理想源与负载有效值':'独立教学波形 · 热量等效',
      latex:p.waveform==='sine'&&p.magneticB>0
        ?'\\begin{gathered}\\Phi=BS\\cos\\theta\\\\e=NBS\\omega\\sin\\theta\\\\\\theta=k\\pi:\\Phi=\\pm BS\\\\e=0\\end{gathered}'
        :p.waveform==='full-wave'
          ?'\\begin{gathered}\\Phi=BS\\cos\\theta\\\\e=NBS\\omega\\sin\\theta\\\\u=\\left|e\\right|'+
            (p.freqHz>0&&s.uPeakV>0?'\\\\T_u=\\tfrac{T}{2}':'')+'\\end{gathered}'
          :p.waveform==='half-wave'
            ?'\\begin{gathered}\\Phi=BS\\cos\\theta\\\\e=NBS\\omega\\sin\\theta\\\\u=\\max(0,e)'+
              (p.freqHz>0&&s.uPeakV>0?'\\\\T_u=T':'')+'\\end{gathered}'
            :isGeneratorLoad(p)?'\\begin{gathered}\\Phi=BS\\cos\\theta\\\\e=NBS\\omega\\sin\\theta\\end{gathered}':'A=NBS\\omega',
      substitutedLatex:'\\begin{gathered}'+(isGeneratorLoad(p)?'e='+classroomEmfText(s,p)+'\\,\\mathrm V\\\\E_m=':'A=')+s.uPeakV.toFixed(2)+'\\,\\mathrm V\\end{gathered}'},
    {id:'ac-rms-heat',label:'纯电阻负载 · 一参考周期热效应',
      latex:p.freqHz>0?'\\begin{gathered}\\langle u^2\\rangle=\\frac1T\\int_0^T u^2dt\\\\U_{\\rm rms}=\\sqrt{\\langle u^2\\rangle}'+
        (p.waveform==='half-wave'?'\\\\U_{\\rm rms}=\\frac{E_m}{2}':'')+'\\\\P_{\\rm avg}=\\frac{U_{\\rm rms}^2}{R}\\end{gathered}':'\\begin{gathered}f=0\\\\U_{\\rm rms}=|u|\\\\P=u^2/R\\end{gathered}',
      substitutedLatex:'\\begin{gathered}U_{\\rm rms}='+s.uRmsV.toFixed(2)+'\\,\\mathrm V\\\\P_{\\rm avg}='+s.pAvgW.toFixed(2)+'\\,\\mathrm W\\end{gathered}'},
    {id:'ac-rms-load',label:'实际累计热量（非平均功率乘任意时刻）',
      latex:'\\begin{gathered}i=u/R\\\\Q(t)=\\int_0^t\\frac{u^2(\\tau)}R\\,d\\tau\\end{gathered}',
      substitutedLatex:'\\begin{gathered}u='+s.uInstV.toFixed(2)+'\\,\\mathrm V\\\\Q='+s.jouleHeatJ.toFixed(3)+'\\,\\mathrm J\\end{gathered}'}
  ]
}),{generatorDiagramBounds,fitGeneratorViewport,generatorBoundsFit});
export default emAcGeneratorRmsPlugin;
