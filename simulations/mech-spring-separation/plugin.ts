import { classroomCompressionStep } from './classroomCompression.js';
import { springAnchor } from './engine.js';
import { degToRad } from '@physforge/physics-core';
import { createWorldMapper,defineSimulationPlugin,resolveLabelBoxes,type CanvasLabel,type LabelObstacle,type ParamFieldSpec,type DiagramPrimitive,type ControlHandle,type ParamValue } from '@physforge/sim-sdk';
import { springSepPresets } from './presets.js';
import { checkInvariants,computeObservables,createInitialState,stepSpringSeparation,type SpringSepParams,type SpringSepState } from './engine.js';
import { springDiagram,springForceVectors,springCoordinates,springInitialView,fitSpringViewport,springBoundsFit,BLOCK_HEIGHT,BLOCK_WIDTH,type SpringRole } from './diagram.js';
const paramSchema: readonly ParamFieldSpec<SpringSepParams>[] = [
  { key: 'mass1', kind: 'number', label: '连簧物块 m₁', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
  { key: 'mass2', kind: 'number', label: '接触物块 m₂', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 2 },
  { key: 'springK', kind: 'number', label: '弹簧劲度系数 k', unit: 'N/m', min: 10, max: 80, step: 5, defaultValue: 30 },
  { key: 'inclineDeg', kind: 'number', label: '斜面倾角 θ', unit: '°', min: 0, max: 45, step: 5, defaultValue: 0 },
  { key: 'initialComp', kind: 'number', label: '初始压缩量 x₀', unit: 'm', min: 0, max: 1.8, step: 0.1, defaultValue: 1 },
  { key: 'externalForce', kind: 'number', label: '右侧拉 m₂ 恒力 F', unit: 'N', min: 0, max: 30, step: 2, defaultValue: 0 }
];


const horizontalStock=springSepPresets.find(scene=>scene.id==='horizontal-natural-length-sep')?.params;
function isHorizontalNaturalStock(p:SpringSepParams):boolean {
  return horizontalStock!==undefined&&Object.entries(horizontalStock).every(([key,value])=>p[key as keyof SpringSepParams]===value);
}
function horizontalStockWorksheetLabels(primitive:DiagramPrimitive):DiagramPrimitive[] {
  if(primitive.kind==='text'&&(primitive.text==='m₁'||primitive.text==='m₂')){
    // Keep each identifier inside its own body, clear of the intersecting
    // force axes at its center. Do not move the body or the force origin.
    return [{...primitive,x:primitive.x-.09,y:primitive.y+.042}];
  }
  if(primitive.kind==='arrow'&&(primitive.label==='F₂₁'||primitive.label==='F弹')){
    // Use a separate caption above the line/coil. The true arrow geometry
    // and endpoints stay exactly as produced by springDiagram.
    const {label,...arrow}=primitive;
    return [arrow,{kind:'mathLabel',x:primitive.x2,y:primitive.y2+.15,text:label,align:'middle',fontSize:13}];
  }
  return [primitive];
}

const inclineStock=springSepPresets.find(scene=>scene.id==='incline-spring-sep')?.params;
function isClassroomInclineStock(p:SpringSepParams):boolean {
  return inclineStock!==undefined&&Object.entries(inclineStock).every(([key,value])=>p[key as keyof SpringSepParams]===value);
}
const earlyPullStock=springSepPresets.find(scene=>scene.id==='external-pull-early-sep')?.params;
function isClassroomEarlyPullStock(p:SpringSepParams):boolean {
  return earlyPullStock!==undefined&&Object.entries(earlyPullStock).every(([key,value])=>p[key as keyof SpringSepParams]===value);
}
function earlyPullWorksheetLabels(q:DiagramPrimitive, hasForces:boolean, firstFree:boolean, gap:number):DiagramPrimitive[] {
  if(firstFree&&q.kind==='text'&&q.text==='s=0（弹簧原长）')return [{...q,x:q.x-.09,y:q.y-.06}];
  if(firstFree&&q.kind==='text'&&q.text.startsWith('间隙 ')){
    const exactGap=gap>0&&gap<.0005
      ?gap.toExponential(2).replace(/e([+-]?\d+)$/,(_match,exponent:string)=>'×10'+String(Number(exponent)).replace(/[-0-9]/g,d=>d==='-'?'⁻':('⁰¹²³⁴⁵⁶⁷⁸⁹'[Number(d)]??d)))
      :gap.toFixed(3);
    // Preserve the true gap bracket even when the positive spacing is subpixel.
    // Its caption sits to the right of the release marker, not across that ink.
    return [{...q,x:q.x+.80,y:q.y+.16,text:'间隙 '+exactGap+' m'}];
  }
  if(!hasForces)return [q];
  if(q.kind==='text'&&(q.text==='m₁'||q.text==='m₂')){
    // Identify each original block near its top-left corner, off its real axes.
    return [{...q,x:q.x-.09,y:q.y+.042}];
  }
  if(!firstFree&&q.kind==='arrow'&&q.label){
    const slots:Readonly<Record<string,readonly [number,number]>>={
      'F弹':[.005,.22], 'F外':[.17,.385], 'F₂₁':[0,.22], 'F₁₂':[.12,.095]
    };
    const shift=slots[q.label];
    if(shift){
      const {label,...geometry}=q;
      // Co-directed arrows may physically share part of a shaft; put only
      // their captions in distinct slots, never counterfeit an offset force.
      return [geometry,{kind:'mathLabel',x:q.x2+shift[0],y:q.y2+shift[1],text:label,align:'middle',fontSize:13}];
    }
  }
  return [q];
}

const zeroTangentStock=springSepPresets.find(scene=>scene.id==='spring-zero-tangent')?.params;
function isClassroomZeroTangentStock(p:SpringSepParams):boolean {
  return zeroTangentStock!==undefined&&Object.entries(zeroTangentStock).every(([key,value])=>p[key as keyof SpringSepParams]===value);
}
function tangentWorksheet(s:SpringSepState,p:SpringSepParams,ink:DiagramPrimitive[],bounds:ReturnType<typeof springDiagram>['bounds']){
  // Near the true turn, the contact and spring shafts can be far below
  // one printed pixel. Keep their actual geometry AND marker types, and
  // move the scoreable reading to a lane apart from the force origins.
  const geometry=ink.flatMap<DiagramPrimitive>(q=>{
    if(q.kind==='text')return q.text==='θ'?[q]:[];
    if(q.kind==='arrow'&&q.label!=='+s'){
      const {label:_,...arrow}=q;return [arrow];
    }
    return [q];
  });
  const {minY,maxY,maxX}=bounds,x=maxX+.31,dy=(maxY-minY)/8.6;
  const note=(row:number,text:string,fontSize=16):DiagramPrimitive=>({
    kind:'mathLabel',x,y:maxY-(row+.85)*dy,text,align:'start',fontSize
  });
  const normal=s.normalForceN===0?'0':s.normalForceN.toPrecision(4);
  const turn=Math.PI/Math.sqrt(p.springK/(p.mass1+p.mass2));
  const v=(s.v1>0?'+':'')+s.v1.toFixed(3);
  return {width:1160,height:540,viewBox:{...bounds,maxX:maxX+3.42},
    title:'零力转折附近 · 两块仍相贴',
    primitives:[...geometry,
      note(0,'零力转折附近 · 两块仍相贴',20),
      note(1,'左下 m₁，右上 m₂；s=0 是弹簧原长'),
      note(2,'此帧 t='+s.t.toFixed(3)+' s；间隙 d=0.000 m'),
      note(3,'块间力 Fₙ='+normal+' N（此帧'+(s.normalForceN>0?'非零':'为零')+'）'),
      note(4,'沿上坡正向 v₁=v₂='+v+' m/s'),
      note(5,'理论首次转折 t*='+turn.toFixed(6)+' s：v=0、Fₙ=0，不脱离'),
      note(6,'重力竖直向下；支持力垂直斜面向外'),
      note(7,'箭尖只示方向；微小力大小以读数为准')
    ]};
}

const infeasibleInitialStock=springSepPresets.find(scene=>scene.id==='spring-initial-release')?.params;
function isClassroomInitialReleaseStock(p:SpringSepParams):boolean {
  return infeasibleInitialStock!==undefined&&Object.entries(infeasibleInitialStock).every(([key,value])=>p[key as keyof SpringSepParams]===value);
}
function initialReleaseWorksheet(s:SpringSepState,p:SpringSepParams,gap:number,required:number,ink:DiagramPrimitive[],bounds:ReturnType<typeof springDiagram>['bounds']){
  // Neither the incident block outlines nor their arrow geometry can
  // separate crowded captions at t=0. Preserve the actual strokes,
  // markers and both construction landmarks; set the readout in a lane.
  const block2Gravity=ink.find(q=>q.kind==='arrow'&&q.label==='m₂g');
  const geometry=ink.flatMap<DiagramPrimitive>(q=>{
    if(q.kind==='text'&&(q.text==='m₁'||q.text==='m₂'||q.text.startsWith('间隙 ')))return [];
    if(q.kind==='text'&&q.text==='s=0（弹簧原长）'&&block2Gravity?.kind==='arrow'){
      // Keep the datum and guide, but give the caption clearance below
      // the actual m₂ gravity tip while the two blocks are still near it.
      const y=Math.min(q.y,block2Gravity.y2-.128);
      return [y===q.y?q:{...q,y}];
    }
    if(q.kind==='arrow'&&q.label!=='+s'){
      const {label:_,...arrow}=q;return [arrow];
    }
    return [q];
  });
  const {minX,maxX,minY,maxY}=bounds,h=maxY-minY;
  // Reserve a reading fraction even as the true free-block extent grows;
  // never shorten the ruler or the evolving physical gap for print.
  const lane=Math.max((maxX-minX)*.90,h*1.18),x=maxX+lane*.10,dy=h/8.6;
  const note=(i:number,text:string,fontSize=16):DiagramPrimitive=>({
    kind:'mathLabel',x,y:maxY-(i+.86)*dy,text,align:'start',fontSize
  });
  const phase=s.t===0?'初始接触不可行 · 立即分离':'两块已分离 · 继续远离';
  const signed=(v:number)=>(v>0?'+':'')+v.toFixed(3);
  const length=gap>0&&gap<.0005?gap.toExponential(2).replace(/e([+-]?\d+)$/,'×10^$1'):gap.toFixed(3);
  return {width:1240,height:540,viewBox:{...bounds,maxX:maxX+lane},title:phase,
    primitives:[...geometry,
      note(0,phase,20),
      note(1,'左下 m₁ 拴轻弹簧；右上 m₂ 受恒力 F外'),
      note(2,'此图 t='+s.t.toFixed(3)+' s；实际间隙 d='+length+' m'),
      note(3,'实际块间力 Fₙ='+s.normalForceN.toFixed(3)+' N；不画块间力箭'),
      note(4,'若初始仍接触，所需 Fₙ,req='+required.toFixed(3)+' N（不可行）'),
      note(5,'沿坡 v₁='+signed(s.v1)+' m/s；v₂='+signed(s.v2)+' m/s'),
      note(6,'沿坡 F弹='+signed(-p.springK*s.s1)+' N（m₁）；F外='+signed(p.externalForce)+' N（m₂）'),
      note(7,'重力竖直向下；支持力 N₁/N₂ 垂直斜面')
    ]};
}

const recontactStock=springSepPresets.find(scene=>scene.id==='spring-recontact')?.params;
function isClassroomRecontactStock(p:SpringSepParams):boolean {
  return recontactStock!==undefined&&Object.entries(recontactStock).every(([key,value])=>p[key as keyof SpringSepParams]===value);
}
function inclineStockWorksheetLabels(primitive:DiagramPrimitive,p:SpringSepParams,tangentInitial=false):DiagramPrimitive[] {
  const {point}=springCoordinates(p);
  const at=(x:number,y:number,s:number,h:number)=>{
    const q=point(s,h);
    return {x:x+q.x,y:y+q.y};
  };
  if(primitive.kind==='text'&&(primitive.text==='m₁'||primitive.text==='m₂')){
    // Put each number just above its own block rather than at the
    // intersection of the real gravity, normal and tangential force axes.
    return [{...primitive,...at(primitive.x,primitive.y,.08,.25)}];
  }
  if(primitive.kind==='arrow'){
    // Force captions occupy disjoint slots in the local slope basis.
    // The arrowheads, force origins and every endpoint remain unchanged.
    const offset=primitive.label==='F弹'?[.045,.20]:
      // In this stock's deeper initial compression the contact caption
      // would cross the s=0 dashed construction normal. Only move the text.
      primitive.label==='F₁₂'?(tangentInitial?[.12,.16]:[.22,.08]):
      primitive.label==='F₂₁'?[-.015,.195]:null;
    if(offset&&primitive.label){
      const {label,...arrow}=primitive;
      return [arrow,{kind:'mathLabel',...at(primitive.x2,primitive.y2,offset[0]!,offset[1]!),
        text:label,align:'middle',fontSize:13}];
    }
  }
  return [primitive];
}

export const mechSpringSeparationPlugin=Object.assign(defineSimulationPlugin<SpringSepParams,SpringSepState>({
  meta:{id:'mech-spring-separation',title:'含弹簧连接体与临界分离模型 (M08)',textbookRef:'人教版 必修第一册 第四章 & 必修二',curriculumTags:['物理观念','科学思维','科学探究'],difficulty:'压轴专题',version:'2.0.0'},
  defaultView:{minScale:.00001,scale:(p,v)=>springInitialView(createInitialState(p),p,v).scale,offsetRatioX:(p,v)=>springInitialView(createInitialState(p),p,v).offsetRatioX,offsetRatioY:(p,v)=>springInitialView(createInitialState(p),p,v).offsetRatioY},
  paramSchema,presets:springSepPresets,engine:{createInitialState,step:stepSpringSeparation,computeObservables,checkInvariants},
  layers:[{id:'spring',label:'真实弹簧与光滑面',defaultVisible:true},{id:'eventPins',label:'分离时刻与位置',defaultVisible:true},{id:'construction',label:'位移、间隙与速度',defaultVisible:true},{id:'forces',label:'实际受力矢量（同力标尺）',defaultVisible:false}],
  telemetryChannels:[
    {key:'normalForceN',label:'两块间接触力 Fₙ',unit:'N',color:'#fbbf24'},
    {key:'a1',label:'m₁ 加速度 a₁',unit:'m/s²',color:'#38bdf8'},
    {key:'a2',label:'m₂ 加速度 a₂',unit:'m/s²',color:'#f472b6'},
    {key:'v1',label:'m₁ 速度 v₁',unit:'m/s',color:'#38bdf8'},
    {key:'v2',label:'m₂ 速度 v₂',unit:'m/s',color:'#f472b6'},
    {key:'gap',label:'实际间隙',unit:'m',color:'#4ade80'},
    {key:'energy',label:'实际机械能 E',unit:'J',color:'#38bdf8'},
    {key:'externalWork',label:'外力功 W',unit:'J',color:'#a78bfa'},
    {key:'s1',label:'m₁ 位移 s₁',unit:'m',color:'#4ade80'}
  ],
  getDirectScalarGroups:p=>{
    if(!Number.isFinite(p.initialComp)||!Number.isFinite(p.inclineDeg))return [];
    const {point}=springCoordinates(p),face=-p.initialComp-BLOCK_WIDTH/2;
    return [{id:'m09-spring-stiffness',label:'弹簧劲度 k（N/m）',keys:['springK'],requiredLayer:'spring',
      position:point((springAnchor(p)+face)/2,BLOCK_HEIGHT+.22)}];
  },
  getControlHandles:(s,p):ControlHandle[]=>{
    if(s.t>0)return [];
    const {point,t}=springCoordinates(p);
    const handles:ControlHandle[]=[];
    const faceS=s.s1-BLOCK_WIDTH/2;
    const faceBottom=point(faceS,0),faceTop=point(faceS,BLOCK_HEIGHT),faceCenter=point(faceS,BLOCK_HEIGHT/2);
    handles.push({
      id:'initial-compression',label:'x₀='+String(p.initialComp)+' m',
      position:faceCenter,hitSegment:{from:faceBottom,to:faceTop},handleKind:'point',color:'#38bdf8',
      onDrag:(wp):Record<string,ParamValue>=>{
        if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
        const requested=-(wp.x*t.x+wp.y*t.y)-BLOCK_WIDTH/2;
        if(!Number.isFinite(requested))return {};
        const x=Math.max(0,Math.min(1.8,requested));
        // A round-trip to the painted anchor must not turn an exact zero-contact
        // turning point into a separation. Keep the ordinary coarse grid elsewhere.
        if(Math.abs(x-p.initialComp)<=1e-10)return {initialComp:p.initialComp};
        const cm=Math.round(x*100)/100;
        const nearTangent=cm>=.9&&cm<=1.1;
        const step=nearTangent?classroomCompressionStep(true,'initialComp',p,cm,.1):.1;
        return {initialComp:step===.01?cm:Math.round(x*10)/10};
      }
    });
    const surface=springDiagram(s,p).items.find(item=>item.role==='surface'&&item.primitive.kind==='line')?.primitive;
    if(surface?.kind==='line'){
      handles.push({
        id:'incline-angle',label:'θ='+String(p.inclineDeg)+'°',
        origin:{x:0,y:0},position:{x:surface.x2,y:surface.y2},handleKind:'angle',color:'#fbbf24',requiredLayer:'spring',
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
          const radiusFromOrigin=Math.hypot(wp.x,wp.y);
          if(!(Number.isFinite(radiusFromOrigin)&&radiusFromOrigin>1e-9))return {};
          const degrees=Math.atan2(wp.y,wp.x)*180/Math.PI;
          if(!Number.isFinite(degrees))return {};
          return {inclineDeg:Math.max(0,Math.min(45,Math.round(degrees/5)*5))};
        }
      });
    }
    return handles;
  },
  getForceVectors:springForceVectors,
  referenceFrames: [
    {
      id: 'cm-frame',
      label: '两物块质心平移系',
      description:'只平移坐标，不宣称质心速度守恒。',
      getOrigin: (s, p) => {
        const theta = degToRad(p.inclineDeg);
        const tangent = { x: Math.cos(theta), y: Math.sin(theta) };
        const normal = { x: -Math.sin(theta), y: Math.cos(theta) };
        const totalMass = p.mass1 + p.mass2;
        const along = (p.mass1 * s.s1 + p.mass2 * (s.s2 + 0.34)) / totalMass;
        return { x: along * tangent.x + 0.12 * normal.x, y: along * tangent.y + 0.12 * normal.y };
      },
      getVelocity: (s, p) => {
        const theta = degToRad(p.inclineDeg);
        const vCm = (p.mass1 * s.v1 + p.mass2 * s.v2) / (p.mass1 + p.mass2);
        return { x: vCm * Math.cos(theta), y: vCm * Math.sin(theta) };
      }
    },
    {
      id: 'block1-frame',
      label: '物块 1 平移参考系',
      getOrigin: (s, p) => {
        const theta = degToRad(p.inclineDeg);
        return { x: s.s1 * Math.cos(theta) - 0.12 * Math.sin(theta), y: s.s1 * Math.sin(theta) + 0.12 * Math.cos(theta) };
      },
      getVelocity: (s, p) => ({ x: s.v1 * Math.cos(degToRad(p.inclineDeg)), y: s.v1 * Math.sin(degToRad(p.inclineDeg)) })
    }
  ],

  sceneSerializer:{exportScene:(_s,params)=>({schemaVersion:'2.0',modelId:'mech-spring-separation',title:'弹簧临界分离',params}),importScene:dsl=>dsl.params as Partial<SpringSepParams>},
  exportDiagramIR:(s,p,opts)=>{
    const d=springDiagram(s,p,opts);
    const ink=d.items.map(i=>i.primitive);
    if(opts?.showForceLabels!==false&&isClassroomInitialReleaseStock(p)&&s.release?.t===0&&s.release.requiredNormalForce<0&&!s.terminal){
      return initialReleaseWorksheet(s,p,computeObservables(s,p).gap??0,s.release.requiredNormalForce,ink,d.bounds);
    }
    if(opts?.showForceLabels!==false&&isClassroomZeroTangentStock(p)&&!s.separated&&!s.terminal){
      if(s.t>0&&Math.abs(s.s1)<.0015&&s.normalForceN<.03){
        return tangentWorksheet(s,p,ink,d.bounds);
      }
      if(s.t===0){
        return {width:960,height:540,viewBox:d.bounds,title:'弹簧连接体 · 真实斜面与接触几何',
          primitives:ink.flatMap(q=>inclineStockWorksheetLabels(q,p,true))};
      }
    }
    if(isClassroomEarlyPullStock(p)){
      const firstFree=s.separated&&!!s.release&&s.s1<0&&s.t-s.release.t<Math.PI/(2*Math.sqrt(p.springK/p.mass1));
      if((s.t===0&&!s.separated)||firstFree){
        const gap=computeObservables(s,p).gap??0;
        const primitives=ink.flatMap(q=>earlyPullWorksheetLabels(q,opts?.showForceLabels!==false,firstFree,gap));
        return {width:960,height:540,viewBox:d.bounds,title:'弹簧连接体 · 真实斜面与接触几何',primitives};
      }
    }
    // The exact named classroom regime is the tested target. A no-forces
    // worksheet needs no clearance from the removed lines.
    const showForces=opts?.showForceLabels!==false;
    const classroomIncline=isClassroomInclineStock(p)||isClassroomRecontactStock(p);
    if(showForces&&classroomIncline&&s.terminal){
      // At first recontact the two bodies really are adjacent; moving their
      // labels locally would misassign them. Preserve every physical stroke
      // and move the annotations into a distinct classroom reading lane.
      const unchangedInk=ink.flatMap<DiagramPrimitive>(q=>{
        if(q.kind==='text')return q.text==='θ'?[q]:[];
        if(q.kind==='arrow'&&q.label!=='+s'){
          const {label:_caption,...geometry}=q;return [geometry];
        }
        return [q];
      });
      const {minY,maxY,maxX}=d.bounds, x=maxX+.31, dy=(maxY-minY)/8.6;
      const label=(row:number,text:string,fontSize=16):DiagramPrimitive=>({
        kind:'mathLabel',x,y:maxY-(row+.85)*dy,text,align:'start',fontSize
      });
      const signed=(n:number)=>(n>0?'+':'')+n.toFixed(3);
      return {width:1160,height:540,viewBox:{...d.bounds,maxX:maxX+3.42},
        title:'弹簧连接体 · 首次再接触（碰撞前）',
        primitives:[...unchangedInk,
          label(0,'首次再接触 · 碰撞前停止',20),
          label(1,'坡下左块 m₁；坡上右块 m₂'),
          label(2,s.release?'分离 t = '+s.release.t.toFixed(3)+' s；s=0 为原长':'分离时刻未记录；s=0 为原长'),
          label(3,'停止帧 t = '+s.t.toFixed(3)+' s；两块间尚无碰撞力'),
          label(4,'沿坡 v₁='+signed(s.v1)+'，v₂='+signed(s.v2)+' m/s'),
          label(5,'竖直向下是重力；垂直斜面向外是支持力'),
          label(6,'F弹只作用于坡下的 m₁；+s 指向上坡'),
          label(7,'分离处的竖线为位置标记，不是额外的力')
        ]};
    }
    const primitives=showForces&&isHorizontalNaturalStock(p)?ink.flatMap(horizontalStockWorksheetLabels):
      showForces&&classroomIncline&&!s.separated?ink.flatMap(q=>inclineStockWorksheetLabels(q,p)):ink;
    return {width:960,height:540,viewBox:d.bounds,title:'弹簧连接体 · 真实斜面与接触几何',primitives};
  },
  formatFormulas:(s,p)=>{
    const o=computeObservables(s,p),f=p.externalForce;
    const phase=s.terminal?'再接触前冻结':s.separated?(s.t===0?'初始即分离':'分离后自由运动'):'共同运动';
    const gap=o.gap??0, gapText=gap>0&&gap<.0005?gap.toExponential(2).replace(/e([+-]?\d+)$/,'\\times 10^{$1}'):gap.toFixed(3);
    const constraint=s.release?.t===0&&s.release.requiredNormalForce<0&&s.t===0?
      '\\\\F_{N,\\mathrm{req}}(0)='+s.release.requiredNormalForce.toFixed(3)+'\\,\\mathrm N':'';
    const liveContact='\\begin{gathered}F_N='+s.normalForceN.toFixed(3)+'\\,\\mathrm N,\\quad a_1='+o.a1!.toFixed(3)+',\\quad a_2='+o.a2!.toFixed(3)+'\\,\\mathrm{m/s^2}\\\\\\text{'+phase+'}\\quad d='+gapText+'\\,\\mathrm m'+constraint+'\\end{gathered}';
    const stockInitialRelease=isClassroomInitialReleaseStock(p);
    // Separate the axes and gap into pronounceable rows; the measured
    // values, units and very small positive gap are the same observables.
    // The negative constraint at t=0 is hypothetical, never an actual force.
    const infeasibleConstraint=stockInitialRelease&&constraint?
      '\\\\'+'\\text{若仍接触：}\\,'+constraint.slice(2):'';
    const stockLiveContact='\\begin{gathered}F_N='+s.normalForceN.toFixed(3)+'\\,\\mathrm N\\\\'+
      'a_1='+o.a1!.toFixed(3)+',\\;a_2='+o.a2!.toFixed(3)+'\\,\\mathrm{m/s^2}\\\\'+
      '\\text{'+phase+'}\\\\d='+gapText+'\\,\\mathrm m'+infeasibleConstraint+'\\end{gathered}';
    const compactLive=isHorizontalNaturalStock(p)||isClassroomRecontactStock(p)||isClassroomEarlyPullStock(p)||isClassroomZeroTangentStock(p)||stockInitialRelease;
    return [
      {id:'contact',label:s.terminal?'首次再接触 · 碰撞前冻结':s.separated?'自由相 · 两体加速度独立':'共同运动 · 单边接触',latex:s.separated?'\\begin{aligned}a_1&=-ks_1/m_1-g\\sin\\theta\\\\a_2&=F/m_2-g\\sin\\theta\\end{aligned}':'F_N=\\frac{-m_2ks-m_1F}{m_1+m_2}',substitutedLatex:compactLive?stockLiveContact:liveContact},
      {id:'critical',label:'真正越界时的临界位置（不是必然分离）',latex:'s_c=-\\frac{m_1F}{m_2k}',substitutedLatex:'s_c='+(-p.mass1*f/(p.mass2*p.springK)).toFixed(3)+'\\,\\mathrm m'},
      {id:'energy',label:'实际机械能与外力功',latex:'\\begin{gathered}E=K+U_s+U_g\\\\E-E_0=W\\end{gathered}',substitutedLatex:'E-E_0='+(o.energy!-s.initialEnergy).toFixed(3)+',\\quad W='+s.externalWork.toFixed(3)+'\\,\\mathrm J'}
    ];
  },
  renderCanvas:(ctx,s,p,vp,layers)=>{
    const m=createWorldMapper(vp),d=springDiagram(s,p),paper=vp.theme==='projector';
    const mark=Math.max(1,Math.min(3,vp.width/1280,vp.height/720)),fontPx=Math.round(13*mark),font=fontPx+'px sans-serif',labelHeight=fontPx+7*mark;
    const palette:Record<SpringRole,string>=paper?{surface:'#64748b',anchor:'#334155',spring:'#92400e',block1:'#0369a1',block2:'#be185d',axis:'#475569',ink:'#0f172a',guide:'#64748b',event:'#9d174d',gravity:'#92400e',support:'#075985',contact:'#be185d',external:'#6d28d9',velocity:'#166534',gap:'#166534'}:{surface:'#6f8297',anchor:'#94a3b8',spring:'#fbbf24',block1:'#38bdf8',block2:'#f472b6',axis:'#cbd5e1',ink:'#e2e8f0',guide:'#94a3b8',event:'#fbbf24',gravity:'#fbbf24',support:'#38bdf8',contact:'#f472b6',external:'#a78bfa',velocity:'#4ade80',gap:'#4ade80'};
    const labels:CanvasLabel[]=[],identities:CanvasLabel[]=[];
    const identityAnchors=new Map<string,{x:number;y:number}>();
    const obstacles:LabelObstacle[]=[...(vp.hostLabelObstacles??[])];
    for(const b of vp.backgroundSymbolOcclusions??[])obstacles.push({x:(b.left+b.right)/2,y:(b.top+b.bottom)/2,width:b.right-b.left,height:b.bottom-b.top});
    for(const [i,{primitive:q,role,layer}] of d.items.entries()){
      if(layer!=='always'&&!layers.has(layer))continue;
      const color=palette[role];ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=(role==='spring'?2.6:role==='surface'?1.8:1.6)*mark;
      if(q.kind==='line'||q.kind==='arrow'){
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);ctx.setLineDash(q.dashed?[5*mark,5*mark]:[]);
        ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        if(q.kind==='arrow'){
          const ang=Math.atan2(b.y-a.y,b.x-a.x);
          const length=Math.hypot(b.x-a.x,b.y-a.y),head=Math.min(8*mark,length*.34);
          if(length>2*mark){ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(ang-.4),b.y-head*Math.sin(ang-.4));ctx.lineTo(b.x-head*Math.cos(ang+.4),b.y-head*Math.sin(ang+.4));ctx.closePath();ctx.fill();}
          if(q.label)labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+Math.sin(ang)*14*mark,y:(a.y+b.y)/2-Math.cos(ang)*14*mark,text:q.label,color,font:'bold '+font,height:labelHeight});
        }
      }else if(q.kind==='polyline'){
        const pts=q.points.map(pt=>m.toScreen(pt.x,pt.y));
        ctx.setLineDash(q.dashed?[5*mark,5*mark]:[]);ctx.beginPath();pts.forEach((a,j)=>j===0?ctx.moveTo(a.x,a.y):ctx.lineTo(a.x,a.y));
        if(q.closed)ctx.closePath();
        if(role==='block1'||role==='block2'){
          if(!paper&&pts.length>=3){const a=pts[0]!,b=pts[2]!,grad=ctx.createLinearGradient(a.x,a.y,b.x,b.y);grad.addColorStop(0,role==='block1'?'#075985':'#9d174d');grad.addColorStop(.68,color);grad.addColorStop(1,'#e2e8f0');ctx.fillStyle=grad;ctx.shadowBlur=9;ctx.shadowColor=color;}else ctx.fillStyle=role==='block1'?'#bfdbfe':'#fbcfe8';
          ctx.fill();ctx.shadowBlur=0;
        }
        ctx.stroke();
      }else if(q.kind==='arc'){
        const c=m.toScreen(q.cx,q.cy);ctx.beginPath();ctx.arc(c.x,c.y,m.len(q.r),-q.startAngle,-q.endAngle,true);ctx.stroke();
      }else if(q.kind==='text'){
        const c=m.toScreen(q.x,q.y);
        // A block identifier belongs to its own block, not an arbitrary free label slot.
        if(q.text==='m₁'||q.text==='m₂'){
          // Preserve the exact physical rectangle. When it no longer has
          // room for normal classroom text, identify it with a screen-space
          // label and a neutral leader (never a force or a magnified body).
          ctx.font='bold '+font;ctx.textAlign='center';ctx.textBaseline='middle';
          const bodyWidth=m.len(BLOCK_WIDTH),bodyHeight=m.len(BLOCK_HEIGHT);
          const angle=degToRad(p.inclineDeg);
          obstacles.push({x:c.x,y:c.y,width:Math.abs(Math.cos(angle))*bodyWidth+Math.abs(Math.sin(angle))*bodyHeight+4*mark,height:Math.abs(Math.sin(angle))*bodyWidth+Math.abs(Math.cos(angle))*bodyHeight+4*mark});
          if(bodyWidth*.8>=ctx.measureText(q.text).width+2*mark&&bodyHeight>=fontPx+4*mark){
            ctx.fillText(q.text,c.x,c.y);
          }else if(c.x>=0&&c.x<=vp.width&&c.y>=0&&c.y<=vp.height){
            const id='identity-'+q.text;
            const side=q.text==='m₁'?-1:1;
            const y=c.y+(c.y+58*mark<vp.height?52:-52)*mark;
            identities.push({id,x:c.x+side*18*mark,y,text:q.text,color:palette[q.text==='m₁'?'block1':'block2'],font:'bold '+font,height:labelHeight});
            identityAnchors.set(id,c);
          }
        }else labels.push({id:'text-'+i,x:c.x,y:c.y,text:q.text,color,font,height:labelHeight});
      }
      ctx.restore();
    }
    const visible=labels.filter(l=>l.x>=0&&l.x<=vp.width&&l.y>=0&&l.y<=vp.height);
    const boxes=resolveLabelBoxes([...identities,...visible],(text,f)=>{ctx.font=f??font;return ctx.measureText(text).width;},vp.width,vp.height,obstacles);
    ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
    for(const box of boxes){
      const a=identityAnchors.get(box.id);
      if(a){
        const dx=box.x-a.x,dy=box.y-a.y,len=Math.hypot(dx,dy);
        if(len>1){
          const from=Math.min(len*.25,m.len(Math.min(BLOCK_WIDTH,BLOCK_HEIGHT))*.45);
          const to=Math.max(from,len-Math.min(box.width*.5/Math.max(Math.abs(dx/len),1e-9),box.height*.5/Math.max(Math.abs(dy/len),1e-9))-3*mark);
          ctx.save();ctx.strokeStyle=palette.guide;ctx.lineWidth=1.1*mark;ctx.setLineDash([3*mark,3*mark]);
          ctx.beginPath();ctx.moveTo(a.x+dx/len*from,a.y+dy/len*from);ctx.lineTo(a.x+dx/len*to,a.y+dy/len*to);ctx.stroke();ctx.restore();
        }
      }
      ctx.font=box.font??font;ctx.fillStyle=box.color;ctx.fillText(box.text,box.x,box.y);
    }
    ctx.restore();
  }
}),{fitSpringViewport,springBoundsFit});
export default mechSpringSeparationPlugin;
