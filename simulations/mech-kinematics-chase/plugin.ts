import { createWorldMapper, defineSimulationPlugin, type DiagramPrimitive, type ParamFieldSpec, type Viewport } from '@physforge/sim-sdk';
import { kinematicsChasePresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepKinematicsChase,
  type KinematicsChaseParams,
  type KinematicsChaseState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<KinematicsChaseParams>[] = [
  {
    key: 'scenario',
    kind: 'select',
    label: '追及相遇情景',
    options: [
      { label: '刹车防撞临界（含反应时间）', value: 'brake-collision-avoid' },
      { label: '匀加速追及匀速（共速极值+相遇）', value: 'accelerate-chase' },
      { label: '双车制动单向锁止分析', value: 'two-stage-overtake' }
    ],
    defaultValue: 'accelerate-chase'
  },
  { key: 'vA0', kind: 'number', label: 'A车初速度 vA0', unit: 'm/s', min: 0, max: 35, step: 1, defaultValue: 0 },
  { key: 'aA', kind: 'number', label: 'A车加速度 aA', unit: 'm/s²', min: -10, max: 8, step: 0.5, defaultValue: 2 },
  { key: 'reactionTime', kind: 'number', label: 'A车反应时间 t反', unit: 's', min: 0, max: 1.5, step: 0.1, defaultValue: 0 },
  { key: 'xB0', kind: 'number', label: '初始间距 xB0', unit: 'm', min: 5, max: 80, step: 1, defaultValue: 16 },
  { key: 'vB0', kind: 'number', label: 'B车初速度 vB0', unit: 'm/s', min: 0, max: 25, step: 1, defaultValue: 8 },
  { key: 'aB', kind: 'number', label: 'B车加速度 aB', unit: 'm/s²', min: -8, max: 6, step: 0.5, defaultValue: 0 },
  {key:'massA',kind:'number',label:'A车质量（仅合力）',unit:'kg',min:500,max:2500,step:100,defaultValue:1000},
  {key:'massB',kind:'number',label:'B车质量（仅合力）',unit:'kg',min:500,max:2500,step:100,defaultValue:1000}
];

/** View extent is an explicitly labelled ten-second teaching horizon, not a physics limit. */
function teachingExtent(p:KinematicsChaseParams):number {
  const q=stepKinematicsChase(createInitialState(p),p,10).nextState;
  return Math.max(30,q.xA,q.xB,p.xB0)*1.04;
}
// Display-only consequence of the explicit mass assumption; never feeds kinematics.
function inferredChaseForces(s:KinematicsChaseState,p:KinematicsChaseParams){
  return {inferredForceAN:(p.massA??1000)*s.aACurrent,inferredForceBN:(p.massB??1000)*s.aBCurrent};
}
/** Only the horizontal coordinate represents physical displacement. The two
 * schematic lanes expand with the displayed range to remain legible as the
 * automatic camera zooms out; Canvas, FBD, handles and DiagramIR share them. */
export function chaseSceneLayout(s:KinematicsChaseState,p:KinematicsChaseParams){
  const extent=teachingExtent(p),range=Math.max(extent,s.xA,s.xB);
  const lane=range*.085;
  return {extent,lane,minX:-extent*.02,maxX:range*1.02,minY:-lane*2,maxY:lane*2.25};
}
export interface ChaseSafeRect {left:number;right:number;top:number;bottom:number}
export function chaseSafeRect(width:number,height:number,occlusion?:{right?:number;bottom?:number;top?:number}):ChaseSafeRect{
  return {left:12,right:Math.min(width-12,occlusion?.right??Infinity),
    top:Math.max(20,occlusion?.top??0),bottom:Math.min(height-20,occlusion?.bottom??Infinity)};
}
function carText(x:number,v:number){return 'x='+x.toFixed(2)+' m · v='+v.toFixed(2)+' m/s';}
// Keep schematic glyphs and text readable on large classroom CSS viewports.
// Scale screen marks only; physical coordinates and axis units are unchanged.
function chaseMarkScale(v:{width:number;height:number}){return Math.max(1,Math.min(3,v.width/1280,v.height/720));}
/** Car is a schematic point marker: only its anchor represents metres.
 * Grow the direct classroom glyph when lane separation permits it. Never
 * enlarge the authored Story artwork or change the physical coordinate. */
export function chaseCarGlyphSize(extentPx:number,lanePx:number,mark:number,direct:boolean){
  const original=Math.max(24*mark,Math.min(44*mark,extentPx*.065));
  return direct?Math.max(original,Math.min(64*mark,extentPx*.105,lanePx*1.15)):original;
}
function chaseLabelPadding(s:KinematicsChaseState,v:{width:number;height:number}){
  // Camera padding reserves half the 13 px monospace label width on either side of a car.
  const chars=Math.max(carText(s.xA,s.vA).length,carText(s.xB,s.vB).length);
  const mark=chaseMarkScale(v);
  return {x:mark*Math.max(104,Math.ceil(chars*4.3)+12),top:26*mark,bottom:mark*(32+17*Math.max(0,s.events.length-1))};
}
export function chaseBoundsInViewport(s:KinematicsChaseState,p:KinematicsChaseParams,v:Viewport,safe:ChaseSafeRect):boolean{
  const b=chaseSceneLayout(s,p),m=createWorldMapper(v),pad=chaseLabelPadding(s,v);
  return m.toX(b.minX)>=safe.left+pad.x&&m.toX(b.maxX)<=safe.right-pad.x&&
    m.toY(b.maxY)>=safe.top+pad.top&&m.toY(b.minY)<=safe.bottom-pad.bottom;
}
export function chaseFitViewport(s:KinematicsChaseState,p:KinematicsChaseParams,v:Viewport,safe:ChaseSafeRect):Viewport|null{
  const b=chaseSceneLayout(s,p),pad=chaseLabelPadding(s,v);
  // Headroom keeps growth from forcing a React state update on every frame.
  const left=safe.left+pad.x+12,right=safe.right-pad.x-12;
  const top=safe.top+pad.top+8,bottom=safe.bottom-pad.bottom-8;
  if(right-left<16||bottom-top<16)return null; // no fabricated safe area on a tiny occluded viewport
  const base=.24*Math.min(v.width,v.height),ppm=Math.min(base*20,(right-left)/(b.maxX-b.minX),(bottom-top)/(b.maxY-b.minY));
  if(!Number.isFinite(ppm)||ppm<=1e-6||base<=0)return null;
  return {...v,scale:ppm/base,
    offsetX:(left+right)/2-.45*v.width-(b.minX+b.maxX)*ppm/2,
    offsetY:(top+bottom)/2-.5*v.height+(b.minY+b.maxY)*ppm/2};
}
const stockBothBrakingPrintParams=kinematicsChasePresets.find(item=>item.id==='both-braking-lock')?.params;
function usesStockBothBrakingPrintNotation(p:KinematicsChaseParams):boolean {
  return stockBothBrakingPrintParams!==undefined&&Object.entries(stockBothBrakingPrintParams)
    .every(([key,value])=>Object.is(p[key as keyof KinematicsChaseParams],value));
}

const stockBrakePrintParams=kinematicsChasePresets.find(item=>item.id==='brake-safe-margin')?.params;
function usesStockBrakePrintNotation(p:KinematicsChaseParams):boolean {
  return stockBrakePrintParams!==undefined&&Object.entries(stockBrakePrintParams)
    .every(([key,value])=>p[key as keyof KinematicsChaseParams]===value);
}
const stockCatchupPrintParams=kinematicsChasePresets.find(item=>item.id==='catchup-acceleration')?.params;
function usesStockCatchupPrintNotation(p:KinematicsChaseParams):boolean {
  return stockCatchupPrintParams!==undefined&&Object.entries(stockCatchupPrintParams)
    .every(([key,value])=>p[key as keyof KinematicsChaseParams]===value);
}
function tickStep(span:number,minimumStep=0):number{
  const raw=Math.max(span/8,minimumStep),pow=10**Math.floor(Math.log10(raw)),r=raw/pow;
  return (r<=1?1:r<=2?2:r<=5?5:10)*pow;
}
export const mechKinematicsChasePlugin=Object.assign(defineSimulationPlugin<KinematicsChaseParams,KinematicsChaseState>({
  meta:{id:'mech-kinematics-chase',title:'运动学追及相遇与多过程图像 (M01)',textbookRef:'人教版 必修第一册 第二章 第4节',curriculumTags:['物理观念','科学思维','科学探究'],difficulty:'高三一轮',version:'2.0.0'},
  defaultView:{minScale:.001,scale:(p,{width,height})=>.58*width/(teachingExtent(p)*.24*Math.min(width,height)),offsetRatioX:-.30,offsetRatioY:-.07},
  paramSchema,
  // scenario is legacy preset provenance: the analytic engine does not branch on it.
  // Keep each teaching situation selectable through PresetSpec, not as a no-op physics input.
  getParamFields:()=>paramSchema.filter(field=>field.key!=='scenario'),
  presets:kinematicsChasePresets,
  getDirectScalarGroups:(p,vp)=>{
    const {lane}=chaseSceneLayout(createInitialState(p),p);
    let a={x:0,y:lane},b={x:p.xB0,y:-lane};
    // A and B remain attached to their input groups, not the distance output.
    // In the narrow catch-up lesson reserve two distinct initial-control slots
    // only if the actual distance/velocity teaching band stays below the shelf.
    if(vp&&vp.width>=300&&vp.width<=500&&usesStockCatchupPrintNotation(p)){
      const m=createWorldMapper(vp);
      const topOfReadout=Math.min(m.toY(lane*2),m.toY(lane)-50);
      if(Number.isFinite(m.ppm)&&m.ppm>0&&topOfReadout>=40){
        const pos=(x:number)=>({x:(x-m.toX(0))/m.ppm,y:(m.toY(0)-20)/m.ppm});
        a=pos(6);b=pos(vp.width-132);
      }
    }
    return [
      {id:'chase-a-initial-inputs',label:'A 车初始运动与合力假设',
        keys:['vA0','aA','reactionTime','massA'],position:a,requiredLayer:'cars'},
      {id:'chase-b-initial-inputs',label:'B 车初始运动与合力假设',
        keys:['vB0','aB','massB'],position:b,requiredLayer:'cars'}
    ];
  },
  engine:{createInitialState,step:stepKinematicsChase,checkInvariants,
    computeObservables:(s,p)=>({...computeObservables(s),...inferredChaseForces(s,p)})},
  layers:[{id:'cars',label:'A/B 质点示意',defaultVisible:true},{id:'eventPins',label:'精确临界事件',defaultVisible:true}],
  telemetryChannels:[
    {key:'vA',label:'A车速度 vA',unit:'m/s',color:'#38bdf8'},
    {key:'vB',label:'B车速度 vB',unit:'m/s',color:'#f472b6'},
    {key:'xA',label:'A车位置 xA',unit:'m',color:'#38bdf8'},
    {key:'xB',label:'B车位置 xB',unit:'m',color:'#f472b6'},
    {key:'deltaX',label:'有向位置差 xB−xA',unit:'m',color:'#4ade80'},
    {key:'minGap',label:'历史最小间距',unit:'m',color:'#fbbf24'},
    {key:'aA',label:'A车加速度',unit:'m/s²',color:'#38bdf8'},
    {key:'aB',label:'B车加速度',unit:'m/s²',color:'#f472b6'}
  ],
  // Masses are explicit adjustable assumptions, used solely for the inferred net force.
  getForceVectors:(s,p)=>{
    const {inferredForceAN,inferredForceBN}=inferredChaseForces(s,p),lane=chaseSceneLayout(s,p).lane;
    const a=[{id:'net-force-a',label:'A 合力 (mA aA)',origin:{x:s.xA,y:lane},force:{x:inferredForceAN,y:0},color:'#38bdf8',category:'net' as const,unit:'N'},
      {id:'net-force-b',label:'B 合力 (mB aB)',origin:{x:s.xB,y:-lane},force:{x:inferredForceBN,y:0},color:'#f472b6',category:'net' as const,unit:'N'}];
    return a.filter(f=>f.force.x!==0);
  },
  getControlHandles:(s,p,viewport)=>{
    if(s.t!==0)return [];
    const {extent,lane}=chaseSceneLayout(s,p);
    const position={x:p.xB0,y:-lane};
    let hitSegment: {from:{x:number;y:number};to:{x:number;y:number}}|undefined;
    if(viewport){
      const m=createWorldMapper(viewport);
      if(Number.isFinite(m.ppm)&&m.ppm>0){
        const mark=chaseMarkScale(viewport);
        const direct=(viewport as Viewport & {directApparatusMarks?:boolean}).directApparatusMarks===true;
        const size=chaseCarGlyphSize(m.len(extent),m.len(lane),mark,direct);
        const halfWidth=size/(2*m.ppm),bodyCenterY=position.y-size*.62*.11/m.ppm;
        hitSegment={from:{x:position.x-halfWidth,y:bodyCenterY},to:{x:position.x+halfWidth,y:bodyCenterY}};
      }
    }
    return [{
      id:'initial-gap',label:'初始间距 xB₀='+p.xB0.toFixed(0)+' m',
      position,handleKind:'point' as const,showWhenIdle:false,color:'#f472b6',requiredLayer:'cars',
      ...(hitSegment?{hitSegment}:{}),
      onDrag:wp=>{
        if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {xB0:p.xB0};
        const bounded=Math.max(5,Math.min(80,wp.x));
        return {xB0:Math.round(bounded)};
      }
    }];
  },
  referenceFrames:[{id:'car-a',label:'A车随动坐标（平移）',description:'仅平移原点；A 加速时为非惯性参考系。',getOrigin:s=>({x:s.xA,y:0}),getVelocity:s=>({x:s.vA,y:0})}],
  sceneSerializer:{exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'mech-kinematics-chase',title:'追及相遇多过程',params}),importScene:dsl=>dsl.params as Partial<KinematicsChaseParams>},
  exportDiagramIR:(s,p,options)=>{
    const {extent,lane,maxX:span}=chaseSceneLayout(s,p),w=extent*.045,h=w*.56,margin=span*.045;
    // Use the same unambiguous plain worksheet notation in SVG and TikZ.
    // The absolute distance is d, not the signed position difference.
    const shortLabels=usesStockBrakePrintNotation(p)||usesStockCatchupPrintNotation(p)||usesStockBothBrakingPrintNotation(p);
    const xName=(body:'A'|'B')=>shortLabels?'x('+body+')':'x_'+body;
    const vName=(body:'A'|'B')=>shortLabels?'v('+body+')':'v_'+body;
    const distanceName=shortLabels?'d':'|\\Delta x|';
    const primitives:DiagramPrimitive[]=[
      {kind:'line',x1:-margin,y1:0,x2:span+margin,y2:0},
      {kind:'line',x1:s.xA,y1:-lane,x2:s.xA,y2:lane,dashed:true},
      {kind:'line',x1:s.xB,y1:-lane,x2:s.xB,y2:lane,dashed:true},
      {kind:'block',cx:s.xA,cy:lane,width:w,height:h,label:'A'},
      {kind:'block',cx:s.xB,cy:-lane,width:w,height:h,label:'B'},
      {kind:'mathLabel',x:s.xA,y:lane+h*1.4,text:xName('A')+'='+s.xA.toFixed(2)+' m',align:'middle'},
      {kind:'mathLabel',x:s.xB,y:-lane-h*1.4,text:xName('B')+'='+s.xB.toFixed(2)+' m',align:'middle'},
      {kind:'mathLabel',x:span*.5,y:lane*2.3,text:distanceName+'='+Math.abs(s.xB-s.xA).toFixed(2)+' m',align:'middle'}
    ];
    if(options?.showVelocityVectors!==false){
      if(s.vA>0)primitives.push({kind:'arrow',x1:s.xA,y1:lane+h,x2:s.xA+s.vA*.5,y2:lane+h,label:vName('A')});
      if(s.vB>0)primitives.push({kind:'arrow',x1:s.xB,y1:-lane+h,x2:s.xB+s.vB*.5,y2:-lane+h,label:vName('B')});
    }
    return {width:900,height:440,viewBox:{minX:-margin,maxX:span+margin+Math.max(s.vA,s.vB)*.5,minY:-lane*2.9,maxY:lane*2.9},title:'一维质点追及相遇（分行仅为示意）',primitives};
  },
  formatFormulas:(s,p)=>[
    {id:'chase-eq',label:'有向位置差与相对速度',latex:String.raw`\begin{gathered}\Delta x=x_B-x_A\\\dot{\Delta x}=v_B-v_A\end{gathered}`,substitutedLatex:`\\Delta x=${(s.xB-s.xA).toFixed(3)}\\,\\mathrm m`},
    {id:'chase-kinematics',label:'每个恒加速度段独立求解；停止后 a=0',latex:String.raw`x=x_s+v_s\tau+\tfrac12a\tau^2`,substitutedLatex:`v_A=${s.vA.toFixed(2)},\\;v_B=${s.vB.toFixed(2)}\\,\\mathrm{m/s}`},
    {id:'chase-gap',label:'实际间距与历史最小间距',latex:String.raw`\begin{gathered}d=|\Delta x|\\d_{\min}=\min_{0\le u\le t}d(u)\end{gathered}`,substitutedLatex:`d_{\\min}=${s.minGap.toFixed(3)}\\,\\mathrm m`}
  ],
  renderCanvas:(ctx,s,p,vp,layers)=>{
    const m=createWorldMapper(vp),paper=vp.theme==='projector',{extent,lane,minX,maxX:span}=chaseSceneLayout(s,p);
    const mark=chaseMarkScale(vp),font=Math.round(13*mark),smallFont=Math.round(12*mark);
    const axis=paper?'#64748b':'#64748b',ink=paper?'#1e293b':'#e2e8f0',blue=paper?'#0369a1':'#38bdf8',pink=paper?'#be185d':'#f472b6',amber=paper?'#92400e':'#fbbf24';
    const line=(x1:number,y1:number,x2:number,y2:number,color:string,width=1,dashed=false)=>{const a=m.toScreen(x1,y1),b=m.toScreen(x2,y2);ctx.strokeStyle=color;ctx.lineWidth=width*mark;ctx.setLineDash(dashed?[5*mark,5*mark]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);};
    const text=(x:number,y:number,label:string,color:string,align:CanvasTextAlign='center')=>{const q=m.toScreen(x,y);ctx.fillStyle=color;ctx.font=font+'px system-ui';ctx.textAlign=align;ctx.fillText(label,q.x,q.y);};
    ctx.save();
    line(minX,0,span,0,axis,1.5);
    line(minX,lane,span,lane,axis,1,true);
    line(minX,-lane,span,-lane,axis,1,true);
    // Keep physical tick spacing readable at narrow widths or long-run zoom.
    ctx.font=font+'px system-ui';
    const minTickPx=Math.max(28*mark,ctx.measureText(String(Number(span.toPrecision(5)))).width+10*mark);
    const tick=tickStep(span,minTickPx/Math.max(1e-9,m.ppm));
    for(let x=0;x<=span;x+=tick){line(x,-lane*.10,x,lane*.10,axis,1);text(x,-lane*.27,String(Number(x.toPrecision(5))),ink);}
    if(vp.width<=500&&usesStockCatchupPrintNotation(p)&&m.ppm>0){
      // This is an axis title, not another tick. Keep the endpoint fixed and
      // separate the first glyph from the stroke by real screen pixels.
      const lastTick=Math.floor(span/tick+1e-9)*tick;
      const lastRight=m.toX(lastTick)+ctx.measureText(String(Number(lastTick.toPrecision(5)))).width/2;
      const labelX=Math.max(m.toX(span)+8,lastRight+9),labelWidth=ctx.measureText('x / m').width;
      if(vp.width-labelX>=labelWidth+4)text((labelX-m.toX(0))/m.ppm,0,'x / m',ink,'left');
      else text(span-5/m.ppm,14/m.ppm,'x / m',ink,'right');
    }else text(span,0,'x / m',ink,'left');
    // When the cars are visible their own letters identify the lanes. A second
    // fixed letter can collide with a car's position/speed readout near x=0.
    if(!layers.has('cars')){
      text(minX+extent*.04,lane*1.55,'A',blue,'left');text(minX+extent*.04,-lane*1.55,'B',pink,'left');
    }
    if(layers.has('cars')){
      const size=chaseCarGlyphSize(m.len(extent),m.len(lane),mark,(vp as typeof vp & {directApparatusMarks?:boolean}).directApparatusMarks===true),height=size*.62;
      for(const car of [{name:'A',x:s.xA,v:s.vA,a:s.aACurrent,y:lane,c:blue},{name:'B',x:s.xB,v:s.vB,a:s.aBCurrent,y:-lane,c:pink}]){
        const q=m.toScreen(car.x,car.y);
        line(car.x,0,car.x,car.y,car.c,1,true);
        // This screen-space car glyph is schematic; its center remains at the true x coordinate.
        ctx.fillStyle=car.c;ctx.beginPath();ctx.roundRect(q.x-size*.5,q.y-height*.10,size,height*.42,Math.min(5*mark,height*.18));ctx.fill();
        ctx.strokeStyle=ink;ctx.lineWidth=Math.max(1.2*mark,size*.025);ctx.stroke();
        ctx.fillStyle=paper?'#f8fafc':'#e2e8f0';ctx.beginPath();
        ctx.moveTo(q.x-size*.27,q.y-height*.09);ctx.lineTo(q.x-size*.12,q.y-height*.40);
        ctx.lineTo(q.x+size*.17,q.y-height*.40);ctx.lineTo(q.x+size*.31,q.y-height*.09);
        ctx.closePath();ctx.fill();ctx.strokeStyle=ink;ctx.lineWidth=mark;ctx.stroke();
        ctx.fillStyle=ink;
        for(const wheelX of [q.x-size*.28,q.x+size*.28]){
          ctx.beginPath();ctx.arc(wheelX,q.y+height*.27,Math.max(2*mark,size*.055),0,Math.PI*2);ctx.fill();
        }
        ctx.fillStyle=paper?'#fff':'#0f172a';ctx.font='bold '+smallFont+'px system-ui';ctx.textAlign='center';ctx.fillText(car.name,q.x,q.y+height*.20);
        ctx.fillStyle=car.c;ctx.font=font+'px ui-monospace,monospace';ctx.fillText(carText(car.x,car.v),q.x,q.y+(car.name==='A'?-height*.5-12*mark:height*.5+17*mark));
      }
      // The vertical distance marker is schematic, not a second physical coordinate.
      // Keep a fixed pixel gap above A's speed readout even at very small zoom.
      // At initial fit the short disconnected stage has a second native toolbar row.
      // Only the annotation moves; body coordinates, distance and signed event do not.
      const compactInitial=vp.width>=300&&vp.width<=500&&vp.height<=250&&s.t===0&&usesStockCatchupPrintNotation(p);
      const gapY=Math.min(m.toY(lane*2),m.toY(lane)-height*.5-32*mark)+(compactInitial?8*mark:0);
      const gapLeft=m.toX(Math.min(s.xA,s.xB)),gapRight=m.toX(Math.max(s.xA,s.xB));
      if(gapRight>gapLeft){
        ctx.strokeStyle=amber;ctx.lineWidth=2*mark;ctx.beginPath();ctx.moveTo(gapLeft,gapY);ctx.lineTo(gapRight,gapY);ctx.stroke();
      }
      ctx.fillStyle=amber;ctx.font=font+'px system-ui';ctx.textAlign='center';
      ctx.fillText(`d = ${Math.abs(s.xB-s.xA).toFixed(2)} m`,(gapLeft+gapRight)/2,gapY-7*mark);
    }
    if(layers.has('eventPins')){
      // Same-instant events are distinct records; combine their labels into one readable pin.
      const groups=new Map<number,typeof s.events[number][]>();
      for(const ev of s.events){const a=groups.get(ev.time)??[];a.push(ev);groups.set(ev.time,a);}
      const labelRows: {left:number;right:number}[][]=[];
      for(const [t,evs] of groups){
        // Stop positions belong to their own car, not always A.
        for(const ev of evs){if(!ev.position)continue;const q=m.toScreen(ev.position.x,0);ctx.fillStyle=amber;ctx.beginPath();ctx.arc(q.x,q.y,4*mark,0,Math.PI*2);ctx.fill();}
        const ev=evs[0]!,x=ev.position?.x??s.xA,q=m.toScreen(x,-lane*2);
        ctx.fillStyle=amber;ctx.textAlign='center';ctx.font=smallFont+'px system-ui';
        const names=evs.map(e=>e.id.startsWith('stop-a')?'A停':e.id.startsWith('stop-b')?'B停':e.id.startsWith('co-vel')?'共速':'相遇').join(' / ');
        const label=names+' '+t.toFixed(3)+'s', half=ctx.measureText(label).width/2+5*mark;
        let row=0;while(labelRows[row]?.some(b=>q.x-half<b.right&&q.x+half>b.left))row++;
        (labelRows[row]??=[]).push({left:q.x-half,right:q.x+half});
        const compact=(vp as typeof vp & {chaseCompactStockCaptionLane?:boolean}).chaseCompactStockCaptionLane;
        // Short screens need a separate caption lane below the B readout.
        // This is a model-local label displacement; event world x stays unchanged.
        const shortCaptionOffset=vp.width<=500?36*mark:0;
        ctx.fillText(label,q.x,q.y+row*17*mark+(compact?17*mark:0)+shortCaptionOffset);
      }
    }
    ctx.restore();
  }
}),{chaseSceneLayout,chaseSafeRect,chaseBoundsInViewport,chaseFitViewport});
export default mechKinematicsChasePlugin;
