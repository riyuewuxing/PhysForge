import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, drawGlowVectorArrow, resolveAndDrawLabels, resolveLabelBoxes, type CanvasLabel, type DiagramPrimitive, type LabelObstacle, type ParamFieldSpec } from '@physforge/sim-sdk';
import { gravityAssistPresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepGravityAssistRendezvous,
  type GravityAssistRendezvousParams,
  type GravityAssistRendezvousState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<GravityAssistRendezvousParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '深空动力学场景',
    defaultValue: 'gravity-assist',
    options: [
      { value: 'gravity-assist', label: '深空引力弹弓掠飞' },
      { value: 'rendezvous', label: '圆轨周期与相位比较' }
    ]
  },
  {
    key: 'flybySide',
    kind: 'select',
    label: '掠飞方位（相对行星运动）',
    defaultValue: 'trailing',
    options: [
      { value: 'trailing', label: '后侧初始偏置' },
      { value: 'leading', label: '前侧初始偏置' }
    ]
  },
  // Keep preset values and two-decimal direct edits on the native range lattice.
  { key: 'muPlanet', kind: 'number', label: '行星引力参数 μ_p', defaultValue: 0.16, min: 0.05, max: 0.4, step: 0.01 },
  { key: 'planetOrbitRadius', kind: 'number', label: '行星轨道半径 r_p', defaultValue: 5.0, min: 2.0, max: 8.0, step: 0.5 },
  { key: 'impactParam', kind: 'number', label: '初始横向偏置 b', defaultValue: 0.38, min: 0.15, max: 1.2, step: 0.01 },
  {
    key: 'rendezvousBurn',
    kind: 'select',
    label: '初始速度比较',
    defaultValue: 'prograde-boost',
    options: [
      { value: 'prograde-boost', label: '正向切向加速（高轨慢落后）' },
      { value: 'retro-lower-catchup', label: '逆向减速降轨（低轨快追赶）' }
    ]
  },
  { key: 'deltaVFraction', kind: 'number', label: '点火变轨 Δv/v₀', defaultValue: 0.06, min: 0.01, max: 0.16, step: 0.01 }
];

function computeS04DefaultView(params: GravityAssistRendezvousParams, view: { width: number; height: number }) {
  const w = Math.max(1, view.width);
  const h = Math.max(1, view.height);
  const base = Math.max(1, 0.24 * Math.min(w, h));
  const availW = 0.62 * w;
  const availH = 0.60 * h;
  const cxScreen = 0.42 * w;
  const cyScreen = 0.47 * h;
  if (params.mode === 'rendezvous') {
    const span = 2.68;
    const ppm = Math.max(0.55 * base, Math.min(1.45 * base, Math.min(availW / span, availH / span)));
    return {
      scale: ppm / base,
      offsetRatioX: (cxScreen - 0.45 * w) / w,
      offsetRatioY: (cyScreen - 0.5 * h) / h
    };
  }
  const minX = params.planetOrbitRadius - 3.75;
  const maxX = params.planetOrbitRadius + 0.95;
  const minY = -1.62;
  const maxY = 1.62;
  const ppm = Math.max(
    0.32 * base,
    Math.min(1.35 * base, Math.min(availW / (maxX - minX), availH / (maxY - minY)))
  );
  const cxWorld = 0.5 * (minX + maxX);
  return {
    scale: ppm / base,
    offsetRatioX: (cxScreen - 0.45 * w - cxWorld * ppm) / w,
    offsetRatioY: (cyScreen - 0.5 * h) / h
  };
}

/** Visible marker sizes are symbolic, not physical planet/craft radii.
 * Keep the former Story/reference export sizes unchanged. */
export function orbitEntityGlyphs(size:number,mark:number,bodyWorldPx:number,direct:boolean){
  const body=Math.max(5,Math.min(size*.9,bodyWorldPx)),probe=Math.max(5,size*.39);
  return direct?{body:Math.max(body,8*mark),probe:Math.max(probe,6*mark)}:{body,probe};
}
export const stseGravityAssistRendezvousPlugin = defineSimulationPlugin<
  GravityAssistRendezvousParams,
  GravityAssistRendezvousState
>({
  meta: {
    id: 'stse-gravity-assist-rendezvous',
    title: '深空引力弹弓与圆轨相位比较 (S04)',
    textbookRef: '人教版 必修第二册 第七章 · 天体变轨与深空探测 STSE',
    curriculumTags: ['物理观念', '科学思维', '科学态度与责任'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  defaultView: {
    scale: (params, view) => computeS04DefaultView(params, view).scale,
    offsetRatioX: (params, view) => computeS04DefaultView(params, view).offsetRatioX,
    offsetRatioY: (params, view) => computeS04DefaultView(params, view).offsetRatioY
  },
  paramSchema,
  presets: gravityAssistPresets,
  getParamFields:p=>paramSchema.filter(f=>(p.mode==='gravity-assist'?['mode','flybySide','muPlanet','planetOrbitRadius','impactParam']:['mode','rendezvousBurn','deltaVFraction']).includes(f.key)),
  getTelemetryChannels:p=>p.mode==='gravity-assist'?[{key:'helioSpeed',label:'局部惯性系速率',unit:'v₀',color:'#38bdf8'},{key:'relativeSpeed',label:'行星系瞬时速率',unit:'v₀',color:'#fbbf24'},{key:'deltaHelioEnergy',label:'比动能变化',unit:'归一化',color:'#4ade80'},{key:'relativeSpecificEnergy',label:'行星系比机械能',unit:'归一化',color:'#a855f7'},{key:'planetFrameSpeedRelErr',label:'等效速率残差',unit:'',color:'#94a3b8'}]:[{key:'phaseLagRad',label:'目标领先角',unit:'rad',color:'#4ade80'},{key:'chaserAngleRad',label:'追踪舱连续相角',unit:'rad',color:'#38bdf8'},{key:'targetAngleRad',label:'目标连续相角',unit:'rad',color:'#fbbf24'}],
  engine: {
    createInitialState,
    step: stepGravityAssistRendezvous,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'orbit', label: '参考系轨迹与矢量展示', defaultVisible: true }
  ],
  telemetryChannels: [
    { key: 'helioSpeed', label: '日心速率 v', unit: 'v₀', color: '#38bdf8' },
    { key: 'deltaHelioEnergy', label: '局部比动能变化 ΔE', unit: '', color: '#4ade80' },
    { key: 'planetFrameSpeedRelErr', label: '行星系速率守恒误差', unit: '', color: '#fbbf24' }
  ],
  getDirectScalarGroups:(params,viewport)=>{
    if(params.mode==='gravity-assist'){
      // Anchors stay in the physical world; SimulationStage's effective viewport
      // projects the same world point into the selected observation frame.
      return [{id:'gravity-assist-planet-inputs',label:'行星参数',keys:['muPlanet','planetOrbitRadius'],
        position:{x:params.planetOrbitRadius,y:0},requiredLayer:'orbit'}];
    }
    // Clear the existing static classroom caption on the measured narrow
    // regular-Web canvas. This changes only the decorative local owner's
    // placement, not object geometry, dynamics or control semantics.
    let captionClearance=0;
    if(viewport&&viewport.width>=335&&viewport.width<=360&&viewport.height>=670&&viewport.height<=790){
      const m=createWorldMapper(viewport),cssPerWorld=Math.abs(m.toY(1)-m.toY(0));
      if(Number.isFinite(cssPerWorld)&&cssPerWorld>1)captionClearance=116/cssPerWorld;
    }
    return [{id:'rendezvous-burn-choice',label:'追踪舱初始切向速度方案',keys:['rendezvousBurn'],
      position:{x:Math.cos(.08),y:Math.sin(.08)-captionClearance},requiredLayer:'orbit'}];
  },
  getControlHandles: (state, params) => {
    // Both handles encode initial conditions. Once the physical trajectory has moved,
    // keep the visible controls from silently describing a trajectory that no longer exists.
    if(!Number.isFinite(state.t)||Math.abs(state.t)>1e-12)return [];
    if (params.mode === 'gravity-assist') {
      const sign = params.flybySide === 'trailing' ? -1 : 1;
      const bx=params.planetOrbitRadius-3.2,by=sign*params.impactParam;
      return [{
        id: 'impact-parameter',
        label: `b=${params.impactParam.toFixed(2)}`,
        position: {x:bx,y:by},
        hitSegment: {from:{x:bx,y:0},to:{x:bx,y:by}},
        handleKind: 'point',
        requiredLayer:'orbit',
        color: '#4ade80',
        onDrag: (worldPos) => {
          if(!Number.isFinite(worldPos.x)||!Number.isFinite(worldPos.y))return {impactParam:params.impactParam,flybySide:params.flybySide};
          const signedDistance = worldPos.y;
          return {
            impactParam: Number(Math.max(0.15, Math.min(1.2, Math.abs(signedDistance))).toFixed(2)),
            flybySide: signedDistance > 0 ? 'leading' : signedDistance < 0 ? 'trailing' : params.flybySide
          };
        }
      }];
    }
    const {x:px,y:py}=state.pos,{x:vx,y:vy}=state.vel;
    if(![px,py,vx,vy].every(Number.isFinite))return [];
    // Normalize after scaling so finite large coordinates do not overflow Math.hypot.
    const position={x:px+.42*vx,y:py+.42*vy};
    if(!Number.isFinite(position.x)||!Number.isFinite(position.y))return [];
    const coordinateScale=Math.max(Math.abs(px),Math.abs(py));
    if(!(coordinateScale>0))return [];
    const scaledX=px/coordinateScale,scaledY=py/coordinateScale;
    const radius=Math.hypot(scaledX,scaledY);
    if(!Number.isFinite(radius)||radius<=0)return [];
    const tangent={x:-scaledY/radius,y:scaledX/radius};
    const sign=params.rendezvousBurn==='prograde-boost'?1:-1;
    return [{id:'rendezvous-initial-tangential-speed',label:'拖动切向速度端点调整 Δv/v₀',
      position,origin:state.pos,hitSegment:{from:state.pos,to:position},handleKind:'vector',requiredLayer:'orbit',showWhenIdle:false,showLabelWhenIdle:false,color:'#fcd34d',
      onDrag:(world)=>{
        if(!Number.isFinite(world.x)||!Number.isFinite(world.y))return {deltaVFraction:params.deltaVFraction};
        const dx=world.x-state.pos.x,dy=world.y-state.pos.y;
        const along=(dx*tangent.x+dy*tangent.y)/.42;
        if(!Number.isFinite(along))return {deltaVFraction:params.deltaVFraction};
        const raw=sign*(along-1);
        if(!Number.isFinite(raw))return {deltaVFraction:params.deltaVFraction};
        const value=Math.round(Math.max(.01,Math.min(.16,raw))*100)/100;
        return Number.isFinite(value)?{deltaVFraction:value}:{deltaVFraction:params.deltaVFraction};
      }}];
  },
  referenceFrames: [
    {
      id: 'heliocentric',
      label: '局部/中心体惯性系',
      description: '掠飞为局部惯性近似；交会为中心体惯性系。',
      getOrigin: () => ({ x: 0, y: 0 }),
      getVelocity: () => ({ x: 0, y: 0 })
    },
    {
      id: 'planet-frame',
      label: '行星随动参考系',
      description: '原点随行星平移，用于比较掠飞前后的相对速率。',
      getOrigin: (state, params) => params.mode === 'gravity-assist'
        ? { x: state.planetPos.x, y: state.planetPos.y }
        : { x: 0, y: 0 },
      getVelocity: (state, params) => params.mode === 'gravity-assist'
        ? { x: state.planetVel.x, y: state.planetVel.y }
        : { x: 0, y: 0 }
    }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'stse-gravity-assist-rendezvous',
      title: '引力弹弓与圆轨相位比较（非对接）',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<GravityAssistRendezvousParams>
  },
  exportDiagramIR: (state, params) => {
    const relative=params.mode==='gravity-assist';
    const trace=state.trail.map(q=>({x:relative?q.x-q.px:q.x,y:relative?q.y-q.py:q.y}));
    const body=relative?{x:0,y:0}:state.planetPos;
    const craft=relative?{x:state.pos.x-state.planetPos.x,y:state.pos.y-state.planetPos.y}:state.pos;
    if (state.trail.at(-1)?.t !== state.t) trace.push(craft);
    const points=[...trace,body,craft,{x:0,y:0}];
    const minX=Math.min(...points.map(q=>q.x),relative?0:-1)-.5,maxX=Math.max(...points.map(q=>q.x),relative?0:1)+.5;
    const minY=Math.min(...points.map(q=>q.y),relative?0:-1)-.55,maxY=Math.max(...points.map(q=>q.y),relative?0:1)+.55;
    const primitives:DiagramPrimitive[]=[
      ...(!relative?[{kind:'circle' as const,cx:0,cy:0,r:1,dashed:true},{kind:'circle' as const,cx:0,cy:0,r:.07,fill:true}]:[]),
      {kind:'trajectory',points:trace,strokeWidth:1.5},
      {kind:'circle',cx:body.x,cy:body.y,r:.065,fill:true},
      {kind:'circle',cx:craft.x,cy:craft.y,r:.045},
      {kind:'text',x:body.x,y:body.y+.12,text:relative?'行星（符号）':'目标舱'},
      {kind:'text',x:craft.x,y:craft.y-.14,text:relative?'探测器':'追踪舱'},
      {kind:'text',x:(minX+maxX)/2,y:maxY-.18,text:relative?'行星平移系 · 局部二体近似':'中心体惯性系 · 归一化相位比较',align:'middle'},
      {kind:'text',x:(minX+maxX)/2,y:minY+.16,text:relative?'t* = '+state.t.toFixed(3)+'；历史样本逐时刻变换':'t* = '+state.t.toFixed(3)+'；目标领先角 '+(state.targetAngleRad-state.chaserAngleRad).toFixed(3)+' rad',align:'middle'}
    ];
    return {width:760,height:480,viewBox:{minX,minY,maxX,maxY},title:relative?'局部二体掠飞：行星平移系':'圆轨周期与相位比较',primitives};
  },
  renderCanvas: (ctx,state,params,viewport,activeLayers)=>{
    if(!activeLayers.has('orbit'))return;
    const m=createWorldMapper(viewport),paper=viewport.theme==='projector',ink=paper?'#1e293b':'#e2e8f0';
    const muted=paper?'#64748b':'#94a3b8',traceColor=paper?'#0369a1':'#38bdf8',targetColor=paper?'#15803d':'#4ade80';
    const relative=params.mode==='gravity-assist'&&viewport.observationFrameId==='planet-frame';
    const labels:CanvasLabel[]=[];
    const size=Math.max(12,Math.min(25,viewport.height*.016));
    const weight=Math.max(2,Math.min(6,viewport.height*.003));
    // Text follows the available CSS viewport; apparatus and velocity glyphs retain size.
    const textScale=Math.max(1,Math.min(viewport.width/1024,viewport.height/571));
    const readoutSize=Math.max(size,Math.round(12*textScale));
    const font=readoutSize+'px system-ui, "Noto Sans CJK SC", sans-serif';
    // Scale real classroom entity labels separately from the fixed readout lane.
    // Compact rendering and the actual world geometry remain unchanged.
    const entityMark=classroomMarkScale(viewport.width,viewport.height);
    const entitySize=Math.max(Math.round(size*entityMark),Math.round(12*textScale+4*(textScale-1)));
    const entityFont=entityMark>1||entitySize>readoutSize?entitySize+'px system-ui, "Noto Sans CJK SC", sans-serif':font;
    const obstacles:LabelObstacle[]=[...(viewport.hostLabelObstacles??[])];
    const storyOrbitClearance=params.mode==='rendezvous'&&(viewport as typeof viewport & {orbitProgradeStoryClearance?: boolean}).orbitProgradeStoryClearance===true;
    const reserveOpticalInk=entityMark>1||storyOrbitClearance;
    const reserveSegment=(a:{x:number;y:number},b:{x:number;y:number},padding:number)=>{
      const n=Math.max(1,Math.min(24,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/Math.max(8,padding))));
      for(let i=0;i<=n;i++)obstacles.push({x:a.x+(b.x-a.x)*i/n,y:a.y+(b.y-a.y)*i/n,width:padding*2,height:padding*2});
    };
    const clearance=Math.max(17,size*1.4);
    ctx.save();
    if(params.mode==='rendezvous'){
      const c=m.toScreen(0,0);
      const targetOrbitRadius=m.len(1);
      ctx.strokeStyle=muted;ctx.lineWidth=1.5;ctx.setLineDash([5,4]);ctx.beginPath();ctx.arc(c.x,c.y,targetOrbitRadius,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);
      if(reserveOpticalInk){
        // The faint dashed reference orbit is real classroom geometry too.
        // Keep label glyphs off the ring without changing its center/radius.
        const n=Math.min(384,Math.max(32,Math.ceil(2*Math.PI*targetOrbitRadius/7)));
        for(let i=0;i<n;i++){
          const a=2*Math.PI*i/n;
          obstacles.push({x:c.x+targetOrbitRadius*Math.cos(a),y:c.y+targetOrbitRadius*Math.sin(a),width:10,height:10});
        }
      }
      ctx.fillStyle=paper?'#b45309':'#fbbf24';ctx.beginPath();ctx.arc(c.x,c.y,Math.max(4*entityMark,m.len(.07)),0,Math.PI*2);ctx.fill();
      labels.push({id:'central',x:c.x,y:c.y+17*entityMark,text:'中心体（符号）',color:muted,font:`${Math.round(12*Math.max(entityMark,textScale))}px ui-sans-serif, system-ui`});
    }
    // Every stored point is real, and the moving frame uses the planet
    // position of that point's own instant. Append the actual current endpoint.
    const body=m.toScreen(state.planetPos.x,state.planetPos.y),craft=m.toScreen(state.pos.x,state.pos.y);
    ctx.lineCap='round';ctx.lineJoin='round';ctx.beginPath();
    // Only the recent screen-space segments are near the current probe label.
    // Reserve their actual painted locations, not a second/modified trajectory.
    const latestTrail: {x:number;y:number}[]=[];
    let previousPaintedTrail:{x:number;y:number}|undefined;
    state.trail.forEach((q,i)=>{
      const pt=relative?m.toScreen(q.x-q.px+state.planetPos.x,q.y-q.py+state.planetPos.y):m.toScreen(q.x,q.y);
      if(i===0)ctx.moveTo(pt.x,pt.y);else ctx.lineTo(pt.x,pt.y);
      if(reserveOpticalInk&&i>=state.trail.length-24)latestTrail.push(pt);
      if(storyOrbitClearance&&previousPaintedTrail&&Math.min(Math.hypot(pt.x-body.x,pt.y-body.y),Math.hypot(previousPaintedTrail.x-body.x,previousPaintedTrail.y-body.y))<96){
        reserveSegment(previousPaintedTrail,pt,Math.max(6,weight*1.35));
      }
      previousPaintedTrail=pt;
    });
    ctx.lineTo(craft.x,craft.y);
    if(reserveOpticalInk){
      latestTrail.push(craft);
      for(let i=1;i<latestTrail.length;i++)
        reserveSegment(latestTrail[i-1]!,latestTrail[i]!,Math.max(6,weight*1.35));
    }
    ctx.strokeStyle=traceColor;ctx.lineWidth=weight*2.15;ctx.globalAlpha=paper?.13:.22;ctx.stroke();
    ctx.lineWidth=weight;ctx.globalAlpha=1;ctx.stroke();

    const direct=(viewport as typeof viewport & {directApparatusMarks?:boolean}).directApparatusMarks===true;
    const glyph=orbitEntityGlyphs(size,entityMark,m.len(.065),direct);
    const bodyRadius=glyph.body,probeRadius=glyph.probe;
    const closePair=direct&&params.mode==='rendezvous'&&Math.hypot(body.x-craft.x,body.y-craft.y)<bodyRadius+probeRadius+12*entityMark;
    ctx.fillStyle=params.mode==='rendezvous'?targetColor:(paper?'#b45309':'#f59e0b');
    ctx.beginPath();ctx.arc(body.x,body.y,bodyRadius,0,Math.PI*2);ctx.fill();
    ctx.strokeStyle=traceColor;ctx.fillStyle=paper?'#e0f2fe':'#0d1a2b';ctx.lineWidth=weight;
    ctx.beginPath();ctx.arc(craft.x,craft.y,probeRadius,0,Math.PI*2);if(!closePair)ctx.fill();ctx.stroke();
    if(closePair){ctx.fillStyle=traceColor;ctx.beginPath();ctx.arc(craft.x,craft.y,Math.max(1.5,2*entityMark),0,Math.PI*2);ctx.fill();}

    // All velocity arrows use the same normalized display interval, rather
    // than normalizing each vector to the same screen length.
    const velocity=relative?{x:state.vel.x-state.planetVel.x,y:state.vel.y-state.planetVel.y}:state.vel;
    const velocityHue=paper?'#9a3412':'#fcd34d';
    const tip=m.toScreen(state.pos.x+.42*velocity.x,state.pos.y+.42*velocity.y);
    const arrowLength=Math.hypot(tip.x-craft.x,tip.y-craft.y);
    if(arrowLength>Math.max(5,size*.39)*1.8){
      drawGlowVectorArrow(ctx,craft.x,craft.y,tip.x,tip.y,velocityHue,Math.max(1.8,weight*.8),Math.min(size*.8,arrowLength*.27));
      labels.push({id:'velocity',x:tip.x,y:tip.y-Math.max(clearance,entitySize*1.4),text:(relative?'行星系':'惯性系')+' |v|='+Math.hypot(velocity.x,velocity.y).toFixed(3),color:velocityHue,font:entityFont});
      if(reserveOpticalInk)reserveSegment(craft,tip,Math.max(6,weight*1.35));
    }
    if(reserveOpticalInk||direct){
      obstacles.push({x:body.x,y:body.y,width:2*(bodyRadius+5),height:2*(bodyRadius+5)});
      obstacles.push({x:craft.x,y:craft.y,width:2*(probeRadius+5),height:2*(probeRadius+5)});
    }
    const entityClearance=entityMark>1||textScale>1?Math.max(clearance,entitySize*1.4):clearance;
    const central=m.toScreen(0,0),dx=body.x-central.x,dy=body.y-central.y;
    const orbitRadius=Math.hypot(dx,dy);
    const bodyCaption=closePair?{x:body.x-48*entityMark,y:body.y-25*entityMark}:storyOrbitClearance&&orbitRadius>0?
      {x:body.x+(bodyRadius+entityClearance+8)*dx/orbitRadius,y:body.y+(bodyRadius+entityClearance+8)*dy/orbitRadius}:
      {x:body.x,y:body.y-bodyRadius-entityClearance*(params.mode==='gravity-assist'?1.15:.6)};
    labels.push(
      {id:'body',x:bodyCaption.x,y:bodyCaption.y,text:params.mode==='rendezvous'?'目标舱':'行星（符号）',color:closePair?targetColor:ink,font:entityFont},
      {id:'craft',x:closePair?craft.x+48*entityMark:craft.x,y:closePair?craft.y+25*entityMark:craft.y+probeRadius+entityClearance*.6,text:params.mode==='rendezvous'?'追踪舱':'探测器',color:traceColor,font:entityFont}
    );
    // Headers are screen anchors, not world-space data.
    const title=params.mode==='rendezvous'?'中心体惯性系 · 归一化相位比较（非对接）':relative?'行星平移系 · 局部二体近似':'局部惯性系 · 匀速平移行星、忽略太阳引力';
    const line=params.mode==='rendezvous'?'目标领先角 '+(state.targetAngleRad-state.chaserAngleRad).toFixed(3)+' rad': '比动能变化 '+(state.helioEnergyCurrent-state.helioEnergyInitial).toFixed(4)+'；等效速率残差 '+state.planetFrameSpeedRelErr.toExponential(2);
    const safe=viewport.presentationReadoutArea;
    const mid=safe?(safe.left+safe.right)/2:viewport.width*.5;
    const top=Math.max(12,safe?.top??12);
    const width=Math.max(120,(safe?safe.right-safe.left:viewport.width)-24);
    // The moving entity captions must reserve the real screen-space header
    // ink, not just the world trajectory. Keep text and all physical points.
    const paintReadout=(text:string,y:number,color:string,readoutFont:string)=>{
      ctx.fillStyle=color;ctx.font=readoutFont;ctx.textAlign='center';ctx.textBaseline='alphabetic';
      const metrics=ctx.measureText(text);
      const left=mid-metrics.actualBoundingBoxLeft,right=mid+metrics.actualBoundingBoxRight;
      const upper=y-metrics.actualBoundingBoxAscent,lower=y+metrics.actualBoundingBoxDescent;
      ctx.fillText(text,mid,y,width);
      // Natural ink is a conservative reservation even if maxWidth condenses
      // the glyphs. Padding accounts for the antialiased edge of the ink.
      const padding=Math.max(3,2*textScale);
      obstacles.push({x:(left+right)/2,y:(upper+lower)/2,width:right-left+2*padding,height:lower-upper+2*padding});
    };
    paintReadout(title,top+readoutSize,ink,'600 '+font);
    paintReadout('t* = '+state.t.toFixed(3)+' | '+line,top+readoutSize*2.3,muted,font);
    const measured=labels.map(label=>{
      if(textScale<=1)return {...label,height:Math.max(22,Math.ceil((label.font===entityFont&&entityMark>1?entitySize:size)*1.25))};
      ctx.font=label.font??entityFont;ctx.textBaseline='middle';
      const ink=ctx.measureText(label.text);
      return {...label,height:Math.max(22,2*Math.max(ink.actualBoundingBoxAscent,ink.actualBoundingBoxDescent)+6*textScale)};
    });
    if(closePair){
      // Resolve the final caption boxes first. Leaders connect the resolved
      // labels to the actual object centers, not to offset/fictitious orbits.
      const boxes=resolveLabelBoxes(measured,(text,font)=>{ctx.font=font??entityFont;return ctx.measureText(text).width;},viewport.width,viewport.height,obstacles);
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      for(const box of boxes){
        if(box.id==='body'||box.id==='craft'){
          const anchor=box.id==='body'?body:craft,radius=box.id==='body'?bodyRadius:probeRadius;
          const dx=box.x-anchor.x,dy=box.y-anchor.y,d=Math.hypot(dx,dy);
          if(d>radius+4){
            const ex=Math.max(box.x-box.width/2,Math.min(box.x+box.width/2,anchor.x));
            const ey=Math.max(box.y-box.height/2,Math.min(box.y+box.height/2,anchor.y));
            ctx.strokeStyle=box.color;ctx.lineWidth=1.25*entityMark;ctx.beginPath();
            ctx.moveTo(anchor.x+dx/d*radius,anchor.y+dy/d*radius);ctx.lineTo(ex,ey);ctx.stroke();
          }
        }
        ctx.font=box.font??entityFont;ctx.fillStyle=box.color;ctx.fillText(box.text,box.x,box.y);
      }
      ctx.restore();
    }else resolveAndDrawLabels(ctx,measured,viewport.width,viewport.height,obstacles);
    ctx.restore();
  },
  formatFormulas: (state, params) => params.mode==='gravity-assist'?[
    {id:'slingshot-rendezvous',label:'局部二体近似 · 参考系速度变换',latex:'\\mathbf{v}_{\\rm local}=\\mathbf{V}_{p}+\\mathbf{v}_{\\rm rel}',substitutedLatex:'\\Delta K_{\\rm local}='+ (state.helioEnergyCurrent-state.helioEnergyInitial).toFixed(4)},
    {id:'relative-energy',label:'行星系比机械能（非瞬时速率恒定）',latex:'\\varepsilon=\\frac12 v_{\\rm rel}^2-\\frac{\\mu_p}{r}'}
  ]:[
    {id:'slingshot-rendezvous',label:'中心力轨道周期比较（归一化）',latex:'T=2\\pi\\sqrt{\\frac{a^3}{GM}}'},
    {id:'target-phase',label:'目标领先角（非对接判据）',latex:'\\Delta\\theta=\\theta_{\\rm target}-\\theta_{\\rm chaser}',substitutedLatex:'\\Delta\\theta='+ (state.targetAngleRad-state.chaserAngleRad).toFixed(4)+'\\,\\mathrm{rad}'}
  ]
});

export default stseGravityAssistRendezvousPlugin;
