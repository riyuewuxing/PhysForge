import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type LabelObstacle, type ParamFieldSpec, type ParamValue, type Viewport } from '@physforge/sim-sdk';
import { CLASSROOM_GRAVITY } from '@physforge/physics-core';
import { incline,world,blockCenter,contactSupport,contactDiagram,contactInitialView,contactBoundsFit,fitContactViewport,drawRelativeVelocityBand,type ContactRole } from './diagram.js';
import { chooseNiceMeterStep } from '../motionCameraKit.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepBlockConveyor,
  type BlockConveyorParams,
  type BlockConveyorState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<BlockConveyorParams>[] = [
  {
    key: 'systemMode',
    kind: 'select',
    label: '动力学场景',
    options: [
      { label: '水平/倾斜传送带模型', value: 'conveyor' },
      { label: '木块—长木板叠放模型', value: 'plank' }
    ],
    defaultValue: 'conveyor'
  },
  {
    key: 'massBlock',
    kind: 'number',
    label: '物块质量 m₁',
    unit: 'kg',
    min: 0.5,
    max: 10,
    step: 0.5,
    defaultValue: 2.0
  },
  {
    key: 'massPlank',
    kind: 'number',
    label: '木板质量 m₂（板块模式）',
    unit: 'kg',
    min: 0.5,
    max: 10,
    step: 0.5,
    defaultValue: 4.0
  },
  {
    key: 'muBlockCarrier',
    kind: 'number',
    label: '块与带/板摩擦因数 μ₁（μs=μk）',
    unit: '',
    min: 0,
    max: 0.8,
    step: 0.05,
    defaultValue: 0.25
  },
  {
    key: 'muGround',
    kind: 'number',
    label: '木板与地面摩擦因数 μ₂',
    unit: '',
    min: 0,
    max: 0.5,
    step: 0.05,
    defaultValue: 0
  },
  {
    key: 'inclineDeg',
    kind: 'number',
    label: '传送带倾角 θ',
    unit: '°',
    min: 0,
    max: 45,
    step: 1,
    defaultValue: 0
  },
  {
    key: 'beltVelocity',
    kind: 'number',
    label: '传送带速度 v带',
    unit: 'm/s',
    min: -6,
    max: 6,
    step: 0.5,
    defaultValue: 4.0
  },
  {
    key: 'blockInitialV',
    kind: 'number',
    label: '物块初速度 v₁₀',
    unit: 'm/s',
    min: -6,
    max: 8,
    step: 0.5,
    defaultValue: 0
  },
  {
    key: 'plankInitialV',
    kind: 'number',
    label: '木板初速度 v₂₀',
    unit: 'm/s',
    min: -4,
    max: 6,
    step: 0.5,
    defaultValue: 0
  },
  {
    key: 'externalForcePlank',
    kind: 'number',
    label: '木板外力 F外（板块模式）',
    unit: 'N',
    min: 0,
    max: 30,
    step: 1,
    defaultValue: 0
  },
  {key:'carrierLengthM',kind:'number',label:'承载面全长 L（0=无限）',unit:'m',min:0,max:30,step:1,defaultValue:0}
];


const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "belt-kinetic-friction",
    "title": "传送带 · 相对滑动时的动摩擦力大小",
    "latex": "f_k=\\htmlClass{pf-live-var}{\\htmlData{param=muBlockCarrier}{\\mu_1}}\\htmlClass{pf-live-var}{\\htmlData{param=massBlock}{m_1}}g\\cos \\htmlClass{pf-live-var}{\\htmlData{param=inclineDeg}{\\theta}}",
    "bindings": [
      {
        "tokenKey": "muBlockCarrier",
        "paramKey": "muBlockCarrier",
        "label": "块与带/板间动摩擦因数 μ₁",
        "unit": "",
        "min": 0,
        "max": 0.8,
        "step": 0.05,
        "precision": 3
      },
      {
        "tokenKey": "massBlock",
        "paramKey": "massBlock",
        "label": "物块质量 m₁",
        "unit": "kg",
        "min": 0.5,
        "max": 10,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "inclineDeg",
        "paramKey": "inclineDeg",
        "label": "传送带倾角 θ",
        "unit": "°",
        "min": 0,
        "max": 45,
        "step": 1,
        "precision": 1
      }
    ],
    "when": {
      "systemMode": [
        "conveyor"
      ]
    }
  },
  {
    "id": "plank-kinetic-friction",
    "title": "水平木板 · 相对滑动时的动摩擦力大小",
    "latex": "f_k=\\htmlClass{pf-live-var}{\\htmlData{param=muBlockCarrier}{\\mu_1}}\\htmlClass{pf-live-var}{\\htmlData{param=massBlock}{m_1}}g",
    "bindings": [
      {
        "tokenKey": "muBlockCarrier",
        "paramKey": "muBlockCarrier",
        "label": "木块—承载面动摩擦因数",
        "unit": "",
        "min": 0,
        "max": 0.8,
        "step": 0.05,
        "precision": 2
      },
      {
        "tokenKey": "massBlock",
        "paramKey": "massBlock",
        "label": "木块质量 m₁",
        "unit": "kg",
        "min": 0.5,
        "max": 10,
        "step": 0.5,
        "precision": 2
      }
    ],
    "when": {
      "systemMode": [
        "plank"
      ]
    }
  }
];
function renderContactCanvas(ctx:CanvasRenderingContext2D,s:BlockConveyorState,p:BlockConveyorParams,vp:Viewport,layers:ReadonlySet<string>,autoFbd=false,sharedLabels?:CanvasLabel[],sharedObstacles?:LabelObstacle[]){
    // Auto-FBD owns the block friction arrow when it can actually draw it.
    const mg=p.massBlock*CLASSROOM_GRAVITY;
    const magnitude=Math.abs(s.frictionOnBlockN);
    const covered=autoFbd&&magnitude>=Math.max(mg,magnitude)*1e-6;
    // In the ordinary lesson, too, the glyph resolver must see the real
    // strokes. Otherwise v₁ appearing one step later displaces f₁ onto its
    // own arrow. Auto FBD continues to supply its pre-existing shared list.
    const localStrokes=sharedObstacles??(p.systemMode==='conveyor'&&incline(p)===0?[]:undefined);
    const d=contactDiagram(s,p,covered),sup=contactSupport(s,p),m=createWorldMapper(vp),paper=vp.theme==='projector';
    const colors:Record<ContactRole,string>=paper?{support:'#334155',block:'#0369a1',trace:'#9d174d',velocity:'#166534',friction:'#9d174d',ink:'#0f172a',event:'#b91c1c'}:{support:'#94a3b8',block:'#38bdf8',trace:'#f472b6',velocity:'#4ade80',friction:'#fbbf24',ink:'#e2e8f0',event:'#fb7185'};
    // CSS viewport scale, not device pixel ratio: projector and UHD need readable marks.
    const mark=classroomMarkScale(vp.width,vp.height);
    const fontPx=Math.round(13*mark),head=9*mark;
    const labels:CanvasLabel[]=[];
    const normal=incline(p),nx=-Math.sin(normal),ny=-Math.cos(normal);
    const clearance=(text:string,bold=false)=>{ctx.font=`${bold?'bold ':''}${fontPx}px sans-serif`;return (Math.abs(nx)*ctx.measureText(text).width+Math.abs(ny)*fontPx)/2+5*mark;};
    // Open-ended parallax reference layer & meter ticks for infinite support mode
    if(!sup.finite&&layers.has('carrier')){
      const beltDepth=p.systemMode==='conveyor'?.52:.3;
      const stepM=chooseNiceMeterStep(sup.right-sup.left,5);
      const farStep=stepM*2;
      const farShift=s.xBlock*0.35;
      const farStart=Math.floor((sup.left-s.xBlock+farShift)/farStep)*farStep;
      ctx.save();
      for(let fm=farStart;fm<=sup.right-s.xBlock+farShift+farStep*0.5;fm+=farStep){
        const wx=s.xBlock+(fm-farShift);
        if(wx<=sup.left+0.25||wx>=sup.right-0.25)continue;
        const edgeFade=Math.min(1,Math.min(wx-sup.left,sup.right-wx)/0.9);
        const pTop=m.toScreen(world(p,wx,0.85).x,world(p,wx,0.85).y);
        const pBot=m.toScreen(world(p,wx,0.02).x,world(p,wx,0.02).y);
        ctx.strokeStyle=paper?`rgba(100,116,139,${(0.18*edgeFade).toFixed(3)})`:`rgba(148,163,184,${(0.16*edgeFade).toFixed(3)})`;
        ctx.lineWidth=1*mark;ctx.setLineDash([4,5]);
        ctx.beginPath();ctx.moveTo(pTop.x,pTop.y);ctx.lineTo(pBot.x,pBot.y);ctx.stroke();
      }
      ctx.setLineDash([]);
      // 1.0x world-space meter scale & origin flag scrolling past as the block advances
      const firstTick=Math.ceil(sup.left/stepM)*stepM;
      ctx.font=`600 ${Math.round(10.5*mark)}px ui-monospace, SFMono-Regular, monospace`;
      ctx.textAlign='center';ctx.textBaseline='top';
      for(let xm=firstTick;xm<=sup.right+1e-6;xm+=stepM){
        const cleanX=Math.abs(xm)<1e-6?0:xm;
        const edgeFade=Math.min(1,Math.min(cleanX-sup.left,sup.right-cleanX)/0.7);
        if(edgeFade<=0.08)continue;
        const isZero=cleanX===0;
        const tA=m.toScreen(world(p,cleanX,-beltDepth).x,world(p,cleanX,-beltDepth).y);
        const tB=m.toScreen(world(p,cleanX,-beltDepth-(isZero?.22:.13)).x,world(p,cleanX,-beltDepth-(isZero?.22:.13)).y);
        ctx.globalAlpha=edgeFade;
        ctx.strokeStyle=isZero?(paper?'#b45309':'#fbbf24'):(paper?'#64748b':'rgba(148,163,184,0.65)');
        ctx.lineWidth=(isZero?2.2:1.3)*mark;
        ctx.beginPath();ctx.moveTo(tA.x,tA.y);ctx.lineTo(tB.x,tB.y);ctx.stroke();
        ctx.fillStyle=isZero?(paper?'#b45309':'#fbbf24'):(paper?'#475569':'#94a3b8');
        ctx.fillText(isZero?'0 m':`${Math.round(cleanX)} m`,tB.x,tB.y+3*mark);
      }
      // Subtle follow-camera indicator anchored cleanly in the stage upper-left safe zone
      if(Math.abs(s.xBlock)>0.4){
        const txt=`▸ 镜头随动 · x = ${s.xBlock.toFixed(1)} m`;
        ctx.globalAlpha=1;
        ctx.font=`700 ${Math.round(10.5*mark)}px sans-serif`;
        const tw=ctx.measureText(txt).width+14*mark,th=20*mark;
        const bx=16*mark;
        const by=14*mark;
        ctx.fillStyle=paper?'rgba(224,242,254,0.92)':'rgba(15,23,42,0.82)';
        ctx.strokeStyle=paper?'rgba(3,105,161,0.45)':'rgba(56,189,248,0.48)';
        ctx.lineWidth=1.1*mark;
        ctx.beginPath();ctx.roundRect(bx,by,tw,th,th/2);ctx.fill();ctx.stroke();
        ctx.fillStyle=paper?'#0369a1':'#38bdf8';
        ctx.textAlign='center';ctx.textBaseline='middle';
        ctx.fillText(txt,bx+tw/2,by+th/2+0.5);
      }
      ctx.restore();
    }
    for(const [i,{primitive:q,role,layer}] of d.items.entries()){
      if(!layers.has(layer))continue;
      const color=colors[role];ctx.save();ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=(role==='trace'?5:2)*mark;
      if(q.kind==='line'||q.kind==='arrow'){
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);
        ctx.setLineDash(q.dashed?[5,5]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        if(q.kind==='arrow'){
          const ang=Math.atan2(b.y-a.y,b.x-a.x);
          const length=Math.hypot(b.x-a.x,b.y-a.y);
          if(localStrokes&&length>2){
            const steps=Math.max(1,Math.ceil(length/7));
            for(let j=0;j<=steps;j++){const t=j/steps,side=j===steps?2*head+4:2*mark+8;localStrokes.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,width:side,height:side});}
          }
          if(length>2){const tip=Math.min(head,length*.45);ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-tip*Math.cos(ang-.4),b.y-tip*Math.sin(ang-.4));ctx.lineTo(b.x-tip*Math.cos(ang+.4),b.y-tip*Math.sin(ang+.4));ctx.closePath();ctx.fill();}
          if(q.label){
            const blockFriction=role==='friction'&&q.label.startsWith('f₁');
            const side=q.label.startsWith('v₂')||q.label.startsWith('f地')?-1:1;
            const gap=clearance(q.label,true)+(blockFriction?m.len(.21):0);
            labels.push({id:'arrow-'+i,x:(a.x+b.x)/2+side*nx*gap,y:(a.y+b.y)/2+side*ny*gap,text:q.label,color,font:`bold ${fontPx}px sans-serif`});
          }
        }
      }else if(q.kind==='polyline'){
        // Paint the material inside the exact contact outline; do not add rollers
        // or physical endpoints to the unwrapped infinite-support schematic.
        if(role==='support'&&layer==='carrier'&&q.points.length===4){
          const points=q.points.map(p=>m.toScreen(p.x,p.y));
          const [top,bottom]=points,belt=p.systemMode==='conveyor';
          if(top&&bottom){
          const body=ctx.createLinearGradient(top.x,top.y,bottom.x,bottom.y);
          const stops:readonly [string,string,string]=belt
            ?(paper?['#dce5ec','#b0becb','#e4e9ef']:['#526171','#263442','#40505e'])
            :(paper?['#f4dfbd','#d4b58a','#b58a58']:['#b18b55','#725331','#9a7546']);
          body.addColorStop(0,stops[0]);body.addColorStop(.45,stops[1]);body.addColorStop(1,stops[2]);
          ctx.beginPath();points.forEach((c,j)=>{if(j===0)ctx.moveTo(c.x,c.y);else ctx.lineTo(c.x,c.y);});ctx.closePath();
          if(!sup.finite){
            // Fade both ends softly so infinite support reads as open-ended, not a sliding bar
            const leftP=m.toScreen(world(p,sup.left,-0.25).x,world(p,sup.left,-0.25).y);
            const rightP=m.toScreen(world(p,sup.right,-0.25).x,world(p,sup.right,-0.25).y);
            const fade=ctx.createLinearGradient(leftP.x,leftP.y,rightP.x,rightP.y);
            fade.addColorStop(0,'rgba(38,52,66,0)');
            fade.addColorStop(0.12,belt?(paper?'#b0becb':'#334155'):(paper?'#d4b58a':'#8a6539'));
            fade.addColorStop(0.88,belt?(paper?'#b0becb':'#334155'):(paper?'#d4b58a':'#8a6539'));
            fade.addColorStop(1,'rgba(38,52,66,0)');
            ctx.fillStyle=fade;
          }else{
            ctx.fillStyle=body;
          }
          ctx.fill();ctx.fillStyle=color;
          }
        }
        if(sup.finite){
          ctx.setLineDash([]);
          ctx.beginPath();q.points.forEach((p,i)=>{const c=m.toScreen(p.x,p.y);if(i===0)ctx.moveTo(c.x,c.y);else ctx.lineTo(c.x,c.y);});if(q.closed)ctx.closePath();ctx.stroke();
        }
      }else if(q.kind==='circle'){
        const c=m.toScreen(q.cx,q.cy);ctx.beginPath();ctx.arc(c.x,c.y,Math.max(2*mark,m.len(q.r)),0,Math.PI*2);if(q.fill)ctx.fill();else ctx.stroke();
      }else if(q.kind==='block'){
        const c=m.toScreen(q.cx,q.cy);ctx.translate(c.x,c.y);ctx.rotate(-(q.angleDeg??0)*Math.PI/180);
        const w=m.len(q.width),h=m.len(q.height);
        // The block stays at its original schematic dimensions and contact
        // plane. A bounded tonal gradient gives the small silhouette depth
        // without a glow or shadow outside its measured geometry.
        const material=ctx.createLinearGradient(0,-h/2,0,h/2);
        material.addColorStop(0,paper?'#d2edf9':'#3c91b9');
        material.addColorStop(.35,paper?'#a2d5e9':'#24658b');
        material.addColorStop(1,paper?'#77b7d2':'#17435d');
        ctx.fillStyle=material;ctx.fillRect(-w/2,-h/2,w,h);ctx.fillStyle=color;
        ctx.strokeRect(-w/2,-h/2,w,h);
        if(q.label){
          // Keep the actual world-space block dimensions; an external label is
          // preferable to artificially widening a point-mass contact schematic.
          const side=s.frictionOnBlockN>0?-1:s.frictionOnBlockN<0?1:s.vBlock>0?-1:1;
          ctx.font=`bold ${fontPx}px sans-serif`;
          const tangentGap=m.len(q.width/2)+(Math.abs(Math.cos(normal))*ctx.measureText(q.label).width+Math.abs(Math.sin(normal))*fontPx)/2+6*mark;
          labels.push({id:'block-'+i,x:c.x+side*Math.cos(normal)*tangentGap+nx*4*mark,y:c.y-side*Math.sin(normal)*tangentGap+ny*4*mark,text:q.label,color:colors.ink,font:`bold ${fontPx}px sans-serif`});
        }
      }else if(q.kind==='text'){const c=m.toScreen(q.x,q.y),gap=layer==='carrier'?Math.max(0,clearance(q.text)-m.len(.26)):0;labels.push({id:'text-'+i,x:c.x-nx*gap,y:c.y-ny*gap,text:q.text,color,font:`${fontPx}px sans-serif`});}
      ctx.restore();
    }
    if(sharedLabels)sharedLabels.push(...labels);
    else resolveAndDrawLabels(ctx,labels,vp.width,vp.height,localStrokes);
}

export const mechBlockConveyorPlugin = Object.assign(defineSimulationPlugin<
  BlockConveyorParams,
  BlockConveyorState
>({
  meta: {
    id: 'mech-block-conveyor',
    title: '动力学板块模型与传送带摩擦力突变',
    textbookRef: '人教版 必修第一册 第四章 第5–6节',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '1.0.0'
  },
  defaultView:{minScale:.001,scale:(p,v)=>contactInitialView(createInitialState(p),p,v).scale,offsetRatioX:(p,v)=>contactInitialView(createInitialState(p),p,v).offsetRatioX,offsetRatioY:(p,v)=>contactInitialView(createInitialState(p),p,v).offsetRatioY},
  getParamFields:p=>paramSchema.filter(f=>['massPlank','muGround','plankInitialV','externalForcePlank'].includes(f.key)?p.systemMode==='plank':['inclineDeg','beltVelocity'].includes(f.key)?p.systemMode==='conveyor':true),
  paramSchema,
  presets: [
    {
      id: 'conveyor-horizontal-startup',
      name: '1. 水平传送带从静止加速至共速',
      description: '物块无初速放上 4 m/s 传送带，观测划痕恰好等于物块对地位移，电机额外耗能一半转化为动能、一半生热。',
      params: {
        systemMode: 'conveyor',
        massBlock: 2.0,
        muBlockCarrier: 0.25,
        inclineDeg: 0,
        beltVelocity: 4.0,
        blockInitialV: 0
      },
      visibleLayers: ['carrier', 'block', 'scratchTrack', 'forceAndVelocity', 'eventPins']
    },
    {
      id: 'conveyor-inclined-downward-break',
      name: '2. 倾斜向下传送带共速摩擦力突变',
      description: '37° 倾斜传送带逆时针向下 4 m/s 运转，因 μ=0.25 < tan37°，共速后滑动摩擦力由向下突变为向上，v-t 出现明显拐点！',
      params: {
        systemMode: 'conveyor',
        massBlock: 2.0,
        muBlockCarrier: 0.25,
        inclineDeg: 37,
        beltVelocity: -4.0,
        blockInitialV: 0
      },
      visibleLayers: ['carrier', 'block', 'scratchTrack', 'forceAndVelocity', 'eventPins']
    },
    {
      id: 'conveyor-misconception-positive-friction',
      name: '3. 易错反例：滑动摩擦力也可以做正功',
      description: '静止物块被高速传送带拖动加速，对地而言滑动摩擦力方向与位移同向，正功使物块动能从 0 增至 mv²/2。',
      params: {
        systemMode: 'conveyor',
        massBlock: 1.5,
        muBlockCarrier: 0.3,
        inclineDeg: 0,
        beltVelocity: 5.0,
        blockInitialV: 0
      },
      visibleLayers: ['carrier', 'block', 'scratchTrack', 'forceAndVelocity', 'eventPins']
    },
    {
      id: 'plank-smooth-ground-momentum',
      name: '4. 光滑地面板块滑行至共速',
      description: '物块以 6 m/s 滑上静止 4 kg 长木板，动量守恒最终共速 2 m/s，实时量化木板位移与相对划痕长度。',
      params: {
        systemMode: 'plank',
        massBlock: 2.0,
        massPlank: 4.0,
        muBlockCarrier: 0.2,
        muGround: 0,
        blockInitialV: 6.0,
        plankInitialV: 0,
        externalForcePlank: 0
      },
      visibleLayers: ['carrier', 'block', 'scratchTrack', 'forceAndVelocity', 'eventPins']
    }
  ],
  engine: {
    createInitialState,
    step: stepBlockConveyor,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'carrier', label: '传送带 / 长木板本体', defaultVisible: true },
    { id: 'block', label: '运动物块', defaultVisible: true },
    { id: 'scratchTrack', label: '相对划痕长度 Δx_rel 可视条', defaultVisible: true },
    { id: 'forceAndVelocity', label: '速度与摩擦力方向矢量', defaultVisible: true },
    { id: 'eventPins', label: '共速临界突变点', defaultVisible: true }
  ],
  telemetryChannels: [
    { key: 'vBlock', label: '物块速度 v物', unit: 'm/s', color: '#38bdf8' },
    { key: 'vCarrier', label: '带/板速度 v带', unit: 'm/s', color: '#fbbf24' },
    { key: 'relativeScratch', label: '累计相对滑移路程 s_rel', unit: 'm', color: '#f472b6' },
    { key: 'frictionHeat', label: '摩擦生热 Q', unit: 'J', color: '#fb7185' },
    { key: 'kineticEnergy', label: '总动能 Ek', unit: 'J', color: '#4ade80' },
    {key:'groundHeat',label:'地面生热 Q₂',unit:'J',color:'#fb7185'},
    {key:'carrierWork',label:'外力/电机功 W',unit:'J',color:'#4ade80'},
    {key:'frictionOnBlockN',label:'有向摩擦力 f₁',unit:'N',color:'#fbbf24'}
  ],
  getDirectScalarGroups:p=>{
    const initial=createInitialState(p), geometry=blockCenter(initial,p);
    const conveyor=p.systemMode==='conveyor';
    return [
      {id:'contact-block-properties',label:'物块质量与接触面摩擦',keys:['massBlock','muBlockCarrier'],
        position:{x:geometry.x+.55,y:geometry.y+.78},requiredLayer:'block'},
      {id:conveyor?'contact-conveyor-properties':'contact-plank-properties',
        label:conveyor?'传送带倾角与承载边界':'木板惯性、地面摩擦与外力',
        keys:conveyor?['inclineDeg','carrierLengthM']:['massPlank','muGround','externalForcePlank','carrierLengthM'],
        position:world(p,initial.xCarrier-1.12,conveyor?-.88:-.76),requiredLayer:'carrier'}
    ];
  },
  getControlHandles:(s,p)=>{
    if(s.t>0||s.terminal)return [];
    const isBelt=p.systemMode==='conveyor',a=incline(p),carrierV=s.vCarrier,blockV=s.vBlock;
    const depth=isBelt ? 0.52 : 0.3,carrierN=-depth-0.62,scale=0.3;
    const carrierOrigin=world(p,s.xCarrier,carrierN),carrierPosition=world(p,s.xCarrier+scale*carrierV,carrierN);
    const blockOrigin=world(p,s.xBlock,.63),blockPosition=world(p,s.xBlock+scale*blockV,.63);
    const projectedSpeed=(wp:{x:number;y:number},origin:{x:number;y:number})=>
      Math.round(((wp.x-origin.x)*Math.cos(a)+(wp.y-origin.y)*Math.sin(a))/scale*2)/2;
    return [
      {id:'carrier-initial-velocity',label:(isBelt?'v带':'v板₀')+'='+carrierV.toFixed(1)+' m/s',position:carrierPosition,origin:carrierOrigin,
        hitSegment:{from:carrierOrigin,to:carrierPosition},handleKind:'vector',color:'#fbbf24',showWhenIdle:true,requiredLayer:'forceAndVelocity',
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
          const speed=projectedSpeed(wp,carrierOrigin);
          return Number.isFinite(speed)?{[isBelt?'beltVelocity':'plankInitialV']:Math.max(isBelt?-6:-4,Math.min(6,speed))}:{};
        }},
      {id:'block-initial-velocity',label:'v₁₀='+blockV.toFixed(1)+' m/s',position:blockPosition,origin:blockOrigin,
        hitSegment:{from:blockOrigin,to:blockPosition},handleKind:'vector',color:'#38bdf8',showWhenIdle:true,requiredLayer:'forceAndVelocity',
        onDrag:(wp):Record<string,ParamValue>=>{
          if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};
          const speed=projectedSpeed(wp,blockOrigin);
          return Number.isFinite(speed)?{blockInitialV:Math.max(-6,Math.min(8,speed))}:{};
        }}
    ];
  },
  getForceVectors:(s,p)=>{
    const a=incline(p),mg=p.massBlock*CLASSROOM_GRAVITY,N=mg*Math.cos(a),origin=blockCenter(s,p),f=s.frictionOnBlockN;
    return [{id:'gravity',label:'mg',origin,force:{x:0,y:-mg},color:'#fbbf24',unit:'N'},
      {id:'normal',label:'F_N',origin,force:{x:-N*Math.sin(a),y:N*Math.cos(a)},color:'#38bdf8',unit:'N'},
      {id:'friction',label:'f₁',origin,force:world(p,f),color:'#f472b6',unit:'N'}];
  },
  referenceFrames:[
    {id:'carrier',label:'带/板材料参考系',getOrigin:(s,p)=>world(p,s.xCarrier),getVelocity:(s,p)=>world(p,s.vCarrier)},
    {id:'block',label:'物块平移参考系',getOrigin:(s,p)=>world(p,s.xBlock),getVelocity:(s,p)=>world(p,s.vBlock)}
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'mech-block-conveyor',
      title: '传送带与板块动力学',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<BlockConveyorParams>
  },
  exportDiagramIR:(s,p)=>{
    const d=contactDiagram(s,p);return {width:900,height:520,viewBox:d.bounds,title:'板块与传送带 · 实际位置和摩擦',primitives:d.items.map(x=>x.primitive)};
  },
  formatFormulas:(s,p)=>{
    const pair=(a:string,b:string)=>'\\begin{gathered}'+a+'\\\\'+b+'\\end{gathered}';
    const n=(x:number,u:string)=>x.toFixed(3)+'\\,\\mathrm{'+u+'}';
    // Live parameter formulas describe a constitutive law, not the actual
    // signed instantaneous force. Keep the latter visible in StageFormulaReadouts.
    const phase=s.coMovingLocked?'静摩擦':'滑动摩擦';
    const actual='f_1='+n(s.frictionOnBlockN,'N')+'\\quad\\text{'+phase+(s.terminal?'（边界前）':'')+'}';
    const stacked='\\begin{gathered}f_1='+n(s.frictionOnBlockN,'N')+'\\\\\\text{'+phase+(s.terminal?'（边界前）':'')+'}\\\\a_1='+n(s.accelerationBlock,'m/s^2')+'\\\\a_2='+n(s.accelerationCarrier,'m/s^2')+'\\end{gathered}';
    return [{id:'m05-force',label:'当前'+phase+'（沿斜面向上/水平向右为正）',latex:actual,substitutedLatex:stacked},
      {id:'scratch-heat',label:'累计滑移路程（不等于净位移）',latex:'Q_1=\\mu_1N\\int |v_1-v_2|dt',substitutedLatex:pair('s_{rel}='+n(s.relativeScratch,'m'),'Q_1='+n(s.frictionHeat,'J'))},
      {id:'m05-ledger',label:'真实功能关系',latex:'\\Delta E+Q_1+Q_2=W',substitutedLatex:pair('Q_2='+n(s.groundHeat,'J'),'W='+n(s.carrierWork,'J'))},
      ...(s.terminal?[{id:'m05-terminal',label:'到达承载边界 · 保留接触前瞬时值',latex:'t='+n(s.t,'s')}]:[])];
  },
  renderCanvas:(ctx,s,p,vp,layers)=>renderContactCanvas(ctx,s,p,vp,layers)
}),{liveFormulas,contactBoundsFit,fitContactViewport,drawRelativeVelocityBand,renderContactCanvas});
export default mechBlockConveyorPlugin;
