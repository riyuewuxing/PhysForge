import { degToRad, radToDeg } from '@physforge/physics-core';
import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, type DiagramPrimitive, type ForceVectorItem, type ParamFieldSpec, type TelemetryChannelSpec } from '@physforge/sim-sdk';
import { shmResonancePresets } from './presets.js';
import { PENDULUM_CARD, fitPendulumFollowCard, fitUnreservedNearZeroCard, pendulumCardWorld } from './diagramGeometry.js';
import { LEGIBLE_CARD_WIDTH, type BobStudioViewport } from './bobStudioFit.js';
import {
  angularDriveAt,
  checkInvariants,
  computeLinearResponseAmplitude,
  computeReferenceCircle,
  effectiveDamping,
  computeNaturalOmega,
  computeObservables,
  computeTheoreticalResonanceOmega,
  createInitialState,
  stepShmResonance,
  type ShmResonanceParams,
  type ShmResonanceState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<ShmResonanceParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '振动模式',
    defaultValue: 'pendulum-compare',
    options: [
      { value: 'pendulum-compare', label: '非线性摆 vs 简谐幽灵摆' },
      { value: 'damped-free', label: '阻尼自由衰减振动' },
      { value: 'forced-resonance', label: '受迫振动与共振峰' }
    ]
  },
  { key: 'lengthL', kind: 'number', label: '摆长 L', unit: 'm', min: 0.4, max: 3, step: 0.1, defaultValue: 1 },
  { key: 'gravityG', kind: 'number', label: '重力加速度 g', unit: 'm/s²', min: 1.6, max: 20, step: 0.2, defaultValue: 9.8 },
  { key: 'massM', kind: 'number', label: '摆球质量 m', unit: 'kg', min: 0.5, max: 5, step: 0.5, defaultValue: 1 },
  { key: 'initialAngleDeg', kind: 'number', label: '初始摆角 θ₀', unit: '°', min: 0, max: 90, step: 1, defaultValue: 20 },
  { key: 'dampingGamma', kind: 'number', label: '阻尼系数 γ', unit: 's⁻¹', min: 0, max: 1.2, step: 0.05, defaultValue: 0.45 },
  { key: 'driveAccelAmp', kind: 'number', label: '受迫驱动幅值 F₀/mL', unit: 's⁻²', min: 0, max: 3, step: 0.1, defaultValue: 0.8 },
  { key: 'driveOmega', kind: 'number', label: '驱动角频率 ωd', unit: 'rad/s', min: 0.5, max: 8, step: 0.005, defaultValue: 3.06 }
];

const shmChannels: readonly TelemetryChannelSpec[] = [
    { key: 'thetaRad', label: '摆角 θ (x轴相图)', unit: 'rad', color: '#38bdf8' },
    { key: 'omega', label: '角速度 ω (y轴相图)', unit: 'rad/s', color: '#4ade80' },
    { key: 'thetaLinearRad', label: '简谐幽灵摆 θ_lin', unit: 'rad', color: '#f472b6' },
    { key: 'mechanicalEnergy', label: '机械能 E', unit: 'J', color: '#fbbf24' },
    { key: 'heatLostJ', label: '累计耗散 Q', unit: 'J', color: '#fb923c' },
    { key: 'driveWorkJ', label: '外驱有符号功 W', unit: 'J', color: '#a78bfa' }
  ];

const forcedPeakStock=shmResonancePresets.find(q=>q.id==='forced-resonance-peak')?.params;
function isExactForcedPeakStock(p:ShmResonanceParams):boolean{
  return !!forcedPeakStock&&Object.entries(forcedPeakStock).every(([key,value])=>p[key as keyof ShmResonanceParams]===value);
}

/** Plain standalone teaching canvas: dock left if possible, otherwise right.
 * When neither side is verified at native teaching size, keep the world card.
 * Sub-620px canvases include the overlapping compact parameter drawer. */
export function placeForcedStandaloneTheoryCard(input:{
  width:number;height:number;pivotX:number;worldX:number;worldY:number;rigHalfWidth:number
}):{x:number;y:number}|null{
  const {width,height,pivotX,worldX,worldY,rigHalfWidth}=input;
  const {width:cardW,height:cardH}=PENDULUM_CARD;
  const edge=12,gap=14;
  if(![width,height,pivotX,worldX,worldY,rigHalfWidth].every(Number.isFinite)||
     width<620||height<cardH+2*edge||pivotX<0||pivotX>width||rigHalfWidth<=0)return null;
  const usableRight=width-cardW-edge;
  const leftLimit=Math.min(usableRight,pivotX-rigHalfWidth-gap-cardW);
  const rightLimit=Math.max(edge,pivotX+rigHalfWidth+gap);
  const x=leftLimit>=edge?Math.min(Math.max(edge,worldX),leftLimit):rightLimit<=usableRight?rightLimit:null;
  return x===null?null:{x,y:Math.min(Math.max(edge,worldY),height-cardH-edge)};
}

const undampedStock=shmResonancePresets.find(q=>q.id==='undamped-resonance')?.params;
function isExactUndampedStock(p:ShmResonanceParams):boolean{
  return !!undampedStock&&Object.entries(undampedStock).every(([key,value])=>p[key as keyof ShmResonanceParams]===value);
}

export const mechShmResonancePlugin = defineSimulationPlugin<ShmResonanceParams, ShmResonanceState>({
  meta: {
    id: 'mech-shm-resonance',
    title: '简谐振动、非线性单摆与受迫共振 (M11)',
    textbookRef: '人教版 选择性必修一 第二章',
    curriculumTags: ['物理观念', '科学探究', '科学思维'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  defaultView: {
    scale: p => Math.min(1, (p.mode==='forced-resonance'?0.85:1.1)/p.lengthL),
    offsetRatioX: -0.01,
    offsetRatioY: p => p.mode==='forced-resonance' ? -0.04 : -0.29
  },
  paramSchema,
  getParamFields: p => {
    const keys=p.mode==='pendulum-compare'?['mode','initialAngleDeg','lengthL','gravityG','massM']:
      p.mode==='damped-free'?['mode','initialAngleDeg','dampingGamma','lengthL','gravityG','massM']:
      ['mode','driveOmega','driveAccelAmp','dampingGamma','initialAngleDeg','lengthL','gravityG','massM'];
    return keys.flatMap(key=>paramSchema.filter(f=>f.key===key));
  },
  getDirectScalarGroups: (params,viewport) => {
    const keys=params.mode==='pendulum-compare'?['gravityG','massM']:
      params.mode==='damped-free'?['gravityG','massM','dampingGamma']:
      ['gravityG','massM','dampingGamma','driveAccelAmp','driveOmega'];
    const label=params.mode==='forced-resonance'?'摆锤与驱动条件':
      params.mode==='damped-free'?'摆锤与阻尼条件':'摆锤条件';
    // Keep the badge opposite the left theory card. Some close-fit preset
    // cameras put the nominal world badge above or beyond the backing canvas.
    // Reproject just the local badge into the right-hand stage lane in those
    // views; neither the painted bob nor the parameter inverse moves.
    const preferred={x:params.lengthL+.55,y:.30*params.lengthL};
    let position=preferred;
    if(viewport){
      const mapper=createWorldMapper(viewport),at=mapper.toScreen(preferred.x,preferred.y);
      if(at.x<5||at.x>viewport.width-5||at.y<5||at.y>viewport.height-5){
        const x=Math.max(5,Math.min(viewport.width-5,.72*viewport.width));
        const y=Math.max(5,Math.min(viewport.height-5,.20*viewport.height));
        const origin=mapper.toScreen(0,0);
        position={x:(x-origin.x)/mapper.ppm,y:(origin.y-y)/mapper.ppm};
      }
    }
    return [{id:'pendulum-dynamic-inputs',label,keys,position,requiredLayer:'pendulum'}];
  },
  presets: shmResonancePresets,
  engine: {
    createInitialState,
    step: stepShmResonance,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'pendulum', label: '非线性摆与等时性幽灵摆', defaultVisible: true },
    { id: 'referenceCircle', label: '参考圆投影联动', defaultVisible: true },
    { id: 'resonanceCurve', label: '线性理论幅频响应', defaultVisible: true }
  ],
  telemetryChannels: shmChannels,
  getTelemetryChannels: p => {
    const keys = p.mode==='pendulum-compare' ? ['thetaRad','thetaLinearRad','omega','mechanicalEnergy'] :
      p.mode==='damped-free' ? ['mechanicalEnergy','heatLostJ','thetaRad','omega','thetaLinearRad'] :
        ['mechanicalEnergy','driveWorkJ','heatLostJ','thetaRad','omega','thetaLinearRad'];
    return keys.flatMap(key=>shmChannels.filter(c=>c.key===key));
  },
  getForceVectors: (state, params) => {
    const L = params.lengthL;
    const bx = L * Math.sin(state.theta);
    const by = -L * Math.cos(state.theta);
    const tMag = params.massM * params.gravityG * Math.cos(state.theta) + params.massM * L * state.omega * state.omega;
    const forces: ForceVectorItem[] = [
      {
        id: 'mg',
        origin: { x: bx, y: by },
        force: { x: 0, y: -params.massM * params.gravityG },
        label: 'mg',
        category: 'gravity',
        color: '#f59e0b'
      },
      {
        id: 'tension',
        origin: { x: bx, y: by },
        force: { x: -tMag * Math.sin(state.theta), y: tMag * Math.cos(state.theta) },
        label: 'R',
        category: 'tension',
        color: '#38bdf8'
      }
    ];
    const tangent = {x: Math.cos(state.theta), y: Math.sin(state.theta)};
    const damping = -2*effectiveDamping(params)*params.massM*L*state.omega;
    const drive = params.massM*L*angularDriveAt(params,state.t);
    if (damping!==0) forces.push({id:'damping',origin:{x:bx,y:by},
      force:{x:damping*tangent.x,y:damping*tangent.y},label:'Fγ',category:'friction',color:'#fb923c'});
    if (drive!==0) forces.push({id:'drive',origin:{x:bx,y:by},
      force:{x:drive*tangent.x,y:drive*tangent.y},label:'Fd',category:'other',color:'#a78bfa'});
    return forces;
  },
  getControlHandles: (s, params) => {
    if(s.t!==0) return [];
    const L=params.lengthL,rad=degToRad(params.initialAngleDeg);
    const position={x:L*Math.sin(rad),y:-L*Math.cos(rad)};
    return [{
      id:'initial-bob-pose',
      label:`初始摆球 θ₀=${params.initialAngleDeg.toFixed(0)}° · L=${params.lengthL.toFixed(1)} m`,
      position,
      hitSegment:{from:{x:0,y:0},to:position},
      handleKind:'point',
      requiredLayer:'pendulum',
      showWhenIdle:false,
      color:'#38bdf8',
      onDrag:wp=>{
        if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))
          return {initialAngleDeg:params.initialAngleDeg,lengthL:params.lengthL};
        const radius=Math.hypot(wp.x,wp.y);
        const lengthL=radius < 1e-9 ? 0.4 : Number((Math.round(Math.max(.4,Math.min(3,radius))*10)/10).toFixed(1));
        // The panel's angle domain is the displayed right-hand 0–90° half-plane.
        // Crossing left of the pivot clamps at its actual 0° boundary; it never mirrors.
        const rawDeg=radius<1e-9?params.initialAngleDeg:radToDeg(Math.atan2(wp.x,-wp.y));
        const initialAngleDeg=Math.round(Math.max(0,Math.min(90,rawDeg)));
        return {initialAngleDeg,lengthL};
      }
    }];
  },
  referenceFrames: [
    {
      id: 'shm-bob',
      label: '摆球随动参考系',
      getOrigin: (s, p) => ({ x: p.lengthL * Math.sin(s.theta), y: -p.lengthL * Math.cos(s.theta) }),
      getVelocity: (s, p) => ({ x: p.lengthL * Math.cos(s.theta) * s.omega, y: p.lengthL * Math.sin(s.theta) * s.omega })
    }
  ],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'mech-shm-resonance',
      title: '简谐与受迫共振模型',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<ShmResonanceParams>
  },
  exportDiagramIR: (state, params) => {
    const L = params.lengthL;
    const bx = L * Math.sin(state.theta);
    const by = -L * Math.cos(state.theta);
    if(isExactUndampedStock(params)){
      const theta=Math.atan2(Math.sin(state.theta),Math.cos(state.theta)),degrees=radToDeg(theta);
      const shown=degrees!==0&&Math.abs(degrees)<.0005?degrees.toExponential(2):degrees.toFixed(3);
      const geometry:DiagramPrimitive[]=[
        {kind:'line',x1:-.6,y1:0,x2:.6,y2:0,strokeWidth:2},
        {kind:'line',x1:0,y1:0,x2:0,y2:-L-.2,dashed:true},
        {kind:'line',x1:0,y1:0,x2:bx,y2:by},{kind:'circle',cx:bx,cy:by,r:.1}
      ];
      // Coincident equilibrium/rod rays at true 0° need no angular stroke.
      if(theta!==0)geometry.push({kind:'arc',cx:0,cy:0,r:Math.min(.35,.35*L),
        startAngle:-Math.PI/2,endAngle:-Math.PI/2+theta});
      const caption=(i:number,text:string,fontSize=14):DiagramPrimitive=>({
        kind:'mathLabel',x:1.22,y:.26-i*.25,text,align:'start',fontSize
      });
      return {width:780,height:440,viewBox:{minX:-1.8,minY:-2.2,maxX:3.3,maxY:1.2},
        title:'无阻尼受迫摆 · 线性谐振奇点',primitives:[...geometry,
          caption(0,'实际摆角 θ = '+shown+'°',15),
          caption(1,'L = '+L.toFixed(1)+' m；ωd = ω₀ = 3.000 rad/s'),
          caption(2,'γ = 0；线性模型无有限周期特解'),
          caption(3,'摆杆和角度取当前非线性状态')
        ]};
    }
    if(isExactForcedPeakStock(params)){
      // The physical rod and its angular dimension share the same rays.
      // The DiagramIR arc takes radians, not degrees; keep tiny angles tiny.
      const theta=Math.atan2(Math.sin(state.theta),Math.cos(state.theta)),degrees=radToDeg(theta);
      const shown=degrees!==0&&Math.abs(degrees)<.0005?degrees.toExponential(2):degrees.toFixed(3);
      const amp=computeLinearResponseAmplitude(params,params.driveOmega);
      const geometry:DiagramPrimitive[]=[
        {kind:'line',x1:-.6,y1:0,x2:.6,y2:0,strokeWidth:2},
        {kind:'line',x1:0,y1:0,x2:0,y2:-L-.2,dashed:true},
        {kind:'line',x1:0,y1:0,x2:bx,y2:by},{kind:'circle',cx:bx,cy:by,r:.1}
      ];
      if(theta!==0)geometry.push({kind:'arc',cx:0,cy:0,r:Math.min(.35,.35*L),
        startAngle:-Math.PI/2,endAngle:-Math.PI/2+theta});
      const caption=(i:number,text:string,fontSize=14):DiagramPrimitive=>({
        kind:'mathLabel',x:1.22,y:.26-i*.25,text,align:'start',fontSize
      });
      return {width:780,height:440,viewBox:{minX:-1.8,minY:-2.2,maxX:3.3,maxY:1.2},
        title:'受迫单摆 · 实际角度与线性参考',primitives:[...geometry,
          caption(0,'实际摆角 θ = '+shown+'°',15),
          caption(1,'L = '+L.toFixed(1)+' m；ω₀ = '+computeNaturalOmega(params).toFixed(3)+' rad/s'),
          caption(2,'驱动 ωd = '+params.driveOmega.toFixed(3)+' rad/s'),
          caption(3,amp===null?'线性特解没有有限幅值':'线性特解 A = '+amp.toFixed(3)+' rad（非实测）')
        ]};
    }
    const dampedStock=shmResonancePresets.find(p=>p.id==='damped-phase-spiral')?.params;
    const dampedWorksheet=!!dampedStock&&Object.entries(dampedStock).every(([key,value])=>
      params[key as keyof ShmResonanceParams]===value);
    if(dampedWorksheet){
      // Diagram IR angles are radians and the solid rod must terminate on
      // the very same end ray as the native angular arc. Do not magnify a
      // small angle, or expose literal TeX in a plain-SVG worksheet label.
      const theta=Math.atan2(Math.sin(state.theta),Math.cos(state.theta)),degrees=radToDeg(theta);
      const shown=degrees!==0&&Math.abs(degrees)<.0005?degrees.toExponential(2):degrees.toFixed(3);
      const primitives:DiagramPrimitive[]=[
        {kind:'line',x1:-.6,y1:0,x2:.6,y2:0,strokeWidth:2},
        {kind:'line',x1:0,y1:0,x2:0,y2:-L-.2,dashed:true},
        {kind:'line',x1:0,y1:0,x2:bx,y2:by},{kind:'circle',cx:bx,cy:by,r:.1}
      ];
      if(theta!==0)primitives.push({kind:'arc',cx:0,cy:0,r:Math.min(.35,.35*L),
        startAngle:-Math.PI/2,endAngle:-Math.PI/2+theta});
      primitives.push(
        {kind:'mathLabel',x:1.03,y:-.25,text:'实际摆角 θ = '+shown+'°',align:'start',fontSize:15},
        {kind:'mathLabel',x:1.03,y:-.47,text:'L = '+L.toFixed(1)+' m；ω₀ = '+computeNaturalOmega(params).toFixed(3)+' rad/s',align:'start',fontSize:14}
      );
      return {width:760,height:440,viewBox:{minX:-1.8,minY:-2.2,maxX:2.8,maxY:.4},
        title:'阻尼自由摆 · 真实角度',primitives};
    }
    const stock = shmResonancePresets.find(p => p.id === 'zero-angle-equilibrium')?.params;
    const zeroWorksheet = !!stock && Object.entries(stock).every(([key, value]) =>
      params[key as keyof ShmResonanceParams] === value) &&
      state.theta === 0 && state.thetaLinear === 0 && state.omega === 0 && state.omegaLinear === 0;
    const smallStock=shmResonancePresets.find(p=>p.id==='small-angle-pendulum-reference')?.params;
    const smallWorksheet=!!smallStock&&Object.entries(smallStock).every(([key,value])=>
      params[key as keyof ShmResonanceParams]===value);
    if(smallWorksheet){
      const lx=L*Math.sin(state.thetaLinear),ly=-L*Math.cos(state.thetaLinear);
      const fmt=(angle:number)=>{const v=radToDeg(angle);return (Math.abs(v)<.0005?0:v).toFixed(3);};
      const labelX=.31;
      // The general SVG angle dimension enlarges a narrow arc for labeling.
      // That would misrepresent this demonstration. Preserve both real rod
      // endpoints and label the signed angles directly without an enlarged arc.
      return {width:640,height:440,viewBox:{minX:-1.8,minY:-2.2,maxX:1.8,maxY:.4},
        title:'小角单摆（2° 初角）· 实线与线性参考',primitives:[
          {kind:'line',x1:-.6,y1:0,x2:.6,y2:0,strokeWidth:2},
          {kind:'line',x1:0,y1:0,x2:0,y2:-L-.2,dashed:true},
          {kind:'line',x1:0,y1:0,x2:bx,y2:by},{kind:'circle',cx:bx,cy:by,r:.1},
          {kind:'line',x1:0,y1:0,x2:lx,y2:ly,dashed:true},{kind:'circle',cx:lx,cy:ly,r:.08,dashed:true},
          {kind:'text',x:labelX,y:-.27,text:'实线：θ = '+fmt(state.theta)+'°',align:'start'},
          {kind:'text',x:labelX,y:-.43,text:'虚线参考：θlin = '+fmt(state.thetaLinear)+'°',align:'start'},
          {kind:'text',x:labelX,y:-.59,text:'L = 1.0 m · ω₀ = '+computeNaturalOmega(params).toFixed(3)+' rad/s',align:'start'}
        ]};
    }
    const primitives: DiagramPrimitive[] = [
      { kind: 'line', x1: -0.6, y1: 0, x2: 0.6, y2: 0, strokeWidth: 2 },
      { kind: 'line', x1: 0, y1: 0, x2: 0, y2: -L - 0.2, dashed: true },
      { kind: 'line', x1: 0, y1: 0, x2: bx, y2: by },
      { kind: 'circle', cx: bx, cy: by, r: 0.1 },
      // The exact equilibrium has coincident angular rays, so its worksheet
      // needs no arc. Plain glyphs are shared by SVG and the print raster path.
      zeroWorksheet
        ? { kind: 'text', x: -.32, y: -.34, text: 'θ = 0° · 静止平衡', align: 'end' }
        : {
            kind: 'arcAngle',
            cx: 0,
            cy: 0,
            r: Math.min(0.35,0.35*L),
            startAngle: -90,
            endAngle: -90 + radToDeg(Math.atan2(Math.sin(state.theta),Math.cos(state.theta))),
            label: '\\theta'
          },
      {
        kind: zeroWorksheet ? 'text' : 'mathLabel',
        x: Math.max(1.5,L+0.2),
        y: -0.3,
        text: zeroWorksheet ? `L = ${L.toFixed(1)} m · ω₀ = ${computeNaturalOmega(params).toFixed(2)} rad/s`
          : `L=${L.toFixed(1)}\\text{m},\\; \\omega_0=${computeNaturalOmega(params).toFixed(2)}`,
        align: 'end'
      }
    ];
    if(params.mode==='pendulum-compare'){
      const gx=L*Math.sin(state.thetaLinear), gy=-L*Math.cos(state.thetaLinear);
      primitives.push({kind:'line',x1:0,y1:0,x2:gx,y2:gy,dashed:true},
        {kind:'circle',cx:gx,cy:gy,r:0.08,dashed:true});
    }
    const bound=Math.max(1.8,L+0.45);
    return {
      width: 640,
      height: 440,
      viewBox: { minX: -bound, minY: -Math.max(2.2,L+0.45), maxX: bound, maxY: Math.max(0.4,by+0.25,params.mode==='forced-resonance'?L+0.2:0.4) },
      title: '单摆与受迫振动配图',
      primitives
    };
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    const m = createWorldMapper(viewport);
    const pivot = m.toScreen(0, 0);
    const pivotX = pivot.x;
    const pivotY = pivot.y;
    const L = params.lengthL;

    const paper=viewport.theme==='projector';
    const ink=paper?'#0f172a':'#e2e8f0';
    const guide=paper?'#64748b':'#94a3b8';
    const blue=paper?'#0369a1':'#38bdf8';
    const pink=paper?'#be185d':'#f472b6';
    const green=paper?'#166534':'#4ade80';
    ctx.save();
    const mark=classroomMarkScale(viewport.width,viewport.height);
    const exactUndamped=isExactUndampedStock(params);
    const rodCaption='理想刚性杆 · '+(params.mode==='pendulum-compare'?'无阻尼自由摆':params.mode==='damped-free'?'阻尼自由摆':
      exactUndamped?'无阻受迫摆':'受迫阻尼摆');
    ctx.font=(13*mark)+'px sans-serif';
    if (activeLayers.has('pendulum')) {
      ctx.strokeStyle=guide; ctx.lineWidth=3*mark;
      ctx.beginPath();ctx.moveTo(m.toX(-0.324),pivotY);ctx.lineTo(m.toX(0.324),pivotY);ctx.stroke();
      ctx.fillStyle=ink;ctx.beginPath();ctx.arc(pivotX,pivotY,4*mark,0,2*Math.PI);ctx.fill();
      const equilibrium=m.toScreen(0,-L-0.18);
      ctx.strokeStyle=guide;ctx.lineWidth=1;ctx.setLineDash([4,4]);
      ctx.beginPath();ctx.moveTo(pivotX,pivotY);ctx.lineTo(equilibrium.x,equilibrium.y);ctx.stroke();ctx.setLineDash([]);
      const ghost=m.toScreen(L*Math.sin(state.thetaLinear),-L*Math.cos(state.thetaLinear));
      ctx.strokeStyle=pink;ctx.lineWidth=1.6;ctx.setLineDash([5,4]);
      ctx.beginPath();ctx.moveTo(pivotX,pivotY);ctx.lineTo(ghost.x,ghost.y);ctx.stroke();
      ctx.beginPath();ctx.arc(ghost.x,ghost.y,Math.max(4,m.len(0.08)),0,2*Math.PI);ctx.stroke();ctx.setLineDash([]);
      const bob=m.toScreen(L*Math.sin(state.theta),-L*Math.cos(state.theta));
      ctx.strokeStyle=ink;ctx.lineWidth=2.2*mark;
      ctx.beginPath();ctx.moveTo(pivotX,pivotY);ctx.lineTo(bob.x,bob.y);ctx.stroke();
      const radius=Math.max(4,m.len(0.06));
      ctx.save();
      if(!paper){
        const grad=ctx.createRadialGradient(bob.x-radius*.32,bob.y-radius*.35,radius*.04,bob.x,bob.y,radius);
        grad.addColorStop(0,'#e0f2fe');grad.addColorStop(.38,blue);grad.addColorStop(1,'#075985');
        ctx.fillStyle=grad;ctx.shadowColor=blue;ctx.shadowBlur=12;
      }else{ctx.fillStyle='#bae6fd';}
      ctx.beginPath();ctx.arc(bob.x,bob.y,radius,0,2*Math.PI);ctx.fill();
      ctx.strokeStyle=blue;ctx.lineWidth=1;ctx.stroke();ctx.restore();
      // Actual angle from vertical, with a principal-angle arc (unwrapped theta remains in telemetry).
      const theta=Math.atan2(Math.sin(state.theta),Math.cos(state.theta));
      if(Math.abs(theta)>0.03){
        ctx.strokeStyle=blue;ctx.lineWidth=1.5;ctx.beginPath();
        ctx.arc(pivotX,pivotY,Math.min(m.len(L*.25),60),Math.PI/2,Math.PI/2-theta,theta>0);ctx.stroke();
      }
      ctx.fillStyle=ink;ctx.textAlign='center';
      ctx.fillText(rodCaption,pivotX,pivotY-16*mark);
    }
    // Ground keeps its world anchor (including manual pan/zoom). The
    // normalized phase card alone may occupy a proven HUD lane in Bob-follow.
    const card=pendulumCardWorld(L);
    const phase=computeReferenceCircle(state,params);
    const {width:cardW,height:cardH}=PENDULUM_CARD,left=0,top=0;
    let u=m.len(card.width)/cardW;
    let origin=m.toScreen(card.x,card.y);
    let followReceipt: Record<string, unknown> | undefined;
    const planned=(viewport as BobStudioViewport).m11BobStudioLayout;
    const referenceVisible=phase&&activeLayers.has('referenceCircle')&&cardW>=142&&(viewport.height>=300||planned!==undefined);
    if(referenceVisible&&!planned&&!('presentationReadoutArea' in viewport)&&viewport.observationFrameId===undefined&&
       params.mode==='pendulum-compare'&&params.initialAngleDeg>=0&&params.initialAngleDeg<=1&&u<1){
      ctx.save();ctx.font=(13*mark)+'px sans-serif';ctx.textAlign='center';
      const text=ctx.measureText(rodCaption);
      const captionLeft=pivotX-Math.max(text.actualBoundingBoxLeft,text.width/2);
      ctx.restore();
      // Support, true rod and both possible bob outlines stay outside this
      // normalized teaching slot for the entire witnessed ±1° excursion.
      const rigLeft=Math.min(captionLeft,m.toX(-.324),m.toX(-L*Math.sin(Math.PI/180))-Math.max(4,m.len(.08))-12);
      const slot=fitUnreservedNearZeroCard(viewport,{mode:params.mode,initialAngleDeg:params.initialAngleDeg,scale:u,x:origin.x,y:origin.y,rigLeft});
      if(slot){origin=slot;u=1;}
    }
    if (viewport.observationFrameId==='shm-bob'&&phase&&activeLayers.has('referenceCircle')) {
      if (planned) {
        // Normalized HUD coordinates are independent of the uniform world
        // camera. Keep native width when it fits; never erase the reference
        // just to claim a narrow viewport passed.
        const slot=planned.card;
        origin=slot?{x:slot.rect.left,y:slot.rect.top}:{x:12,y:72};
        u=slot?(slot.rect.right-slot.rect.left)/cardW:Math.max(u,LEGIBLE_CARD_WIDTH/cardW);
        const status=planned.status==='FIT'
          ? slot?.lane==='left'?'PLACED_FIXED_LEFT':'PLACED_FIXED_BELOW'
          : planned.status;
        followReceipt={status, painted:Boolean(referenceVisible), rect:{left:origin.x,top:origin.y,
          right:origin.x+u*cardW,bottom:origin.y+u*cardH},
          ...(planned.rig?{worldLeft:planned.rig.left,rig:planned.rig}:{}), ...(slot?{clearance:slot.clearance}:{}),
          anchor:{x:planned.x,y:planned.y,ppm:planned.ppm}};
      } else {
        const area=viewport.presentationReadoutArea, obstacles=viewport.hostLabelObstacles;
        let status='HOLD_EXISTING_CANVAS_MIN_HEIGHT';
        let placed: ReturnType<typeof fitPendulumFollowCard> = null;
        if (referenceVisible) {
          status='HOLD_NO_VERIFIED_WORKBENCH_LANE';
          if (area&&obstacles) {
            ctx.save();
            ctx.font=(13*mark)+'px sans-serif';ctx.textAlign='center';
            const rodLabelLeft=ctx.measureText('理想刚性杆 · 无阻尼自由摆').actualBoundingBoxLeft;
            ctx.font='bold 12px sans-serif';ctx.textAlign='left';
            const handleLabelLeft=ctx.measureText('θ₀='+params.initialAngleDeg.toFixed(0)+'°').width+30;
            ctx.font='bold 13px sans-serif';
            const titleWidth=ctx.measureText('线性参考圆（归一化）').actualBoundingBoxRight;
            ctx.font='12px sans-serif';
            const numberWidth=Math.max(ctx.measureText('A = '+phase.radius.toFixed(3)+' m').actualBoundingBoxRight,
              ctx.measureText('X = Lθlin = -'+phase.radius.toFixed(3)+' m').actualBoundingBoxRight);
            ctx.restore();
            status='HOLD_NO_PROVEN_FIXED_LEFT_LANE';
            // Actual font ink must also fit the original card's label area.
            if (Math.max(titleWidth,numberWidth)<=cardW-20) {
              placed=fitPendulumFollowCard({ area, height: viewport.height, bobX:m.toX(L*Math.sin(state.theta)),
                ppm:m.ppm, length:L, angle:degToRad(params.initialAngleDeg), rodLabelLeft, handleLabelLeft, obstacles });
            }
            if (placed) { origin={x:placed.left,y:placed.top};status='PLACED_FIXED_LEFT'; }
          }
        }
        followReceipt={status, painted:Boolean(referenceVisible), rect:{left:origin.x,top:origin.y,
          right:origin.x+u*cardW,bottom:origin.y+u*cardH}, ...(placed?{worldLeft:placed.worldLeft,clearance:placed.clearance}:{})};
      }
    }
    // This opt-in is absent in fullscreen, Story, tools, manual views and the
    // standalone host. Only the exact ordinary Ground theory card moves.
    const useForcedTeachingHosts=exactUndamped||isExactForcedPeakStock(params);
    let placedStockTheory=false;
    if(viewport.m11ForcedGroundTheoryCard===true&&useForcedTeachingHosts&&
       activeLayers.has('resonanceCurve')&&u>0&&u<1&&viewport.width>=900&&viewport.height>=460){
      // Leave the entire true/linear rod sweep and the outer bob + halo clear,
      // including motion outside the observed transient, not just the t=0 pose.
      const rigLeft=pivotX-m.len(L)-Math.max(4,m.len(.08))-12;
      const roomRight=Math.min(viewport.width-18,rigLeft-16);
      const x=Math.min(Math.max(18,origin.x),roomRight-cardW);
      const y=Math.max(86,Math.min(origin.y,viewport.height-cardH-28));
      if(x>=18&&y+cardH<=viewport.height-28){origin={x,y};u=1;placedStockTheory=true;}
    }
    // The standalone host identifies only a plain rendering surface; the
    // exact model fingerprint, presentation geometry and fallback live here.
    let standaloneCardFits=false;
    const plainStandalone=(viewport as typeof viewport&{standaloneTeachingCanvas?:true}).standaloneTeachingCanvas===true;
    if(plainStandalone&&!viewport.m11ForcedGroundTheoryCard&&!viewport.m11ForcedStoryTheoryCard&&
       useForcedTeachingHosts&&activeLayers.has('resonanceCurve')&&u>0&&u<1){
      ctx.save();ctx.font=(13*mark)+'px sans-serif';ctx.textAlign='center';
      const caption=ctx.measureText(rodCaption);ctx.restore();
      const half=Math.max(caption.actualBoundingBoxLeft,caption.actualBoundingBoxRight,caption.width/2,
        m.len(L)+Math.max(4,m.len(.08))+12)+2;
      const slot=placeForcedStandaloneTheoryCard({width:viewport.width,height:viewport.height,
        pivotX,worldX:origin.x,worldY:origin.y,rigHalfWidth:half});
      if(slot){origin=slot;u=1;standaloneCardFits=true;placedStockTheory=true;}
    }
    const forcedStoryCard=viewport.m11ForcedStoryTheoryCard;
    if(forcedStoryCard&&useForcedTeachingHosts&&activeLayers.has('resonanceCurve')){
      origin={x:forcedStoryCard.x,y:forcedStoryCard.y};u=forcedStoryCard.scale;placedStockTheory=true;
    }
    ctx.save();
    ctx.translate(origin.x,origin.y);
    ctx.scale(u,u);
    const panel=()=>{
      ctx.fillStyle=paper?'rgba(248,250,252,.97)':'rgba(15,23,42,.9)';
      ctx.strokeStyle=paper?'#94a3b8':'rgba(148,163,184,.4)';ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(left,top,cardW,cardH,9);ctx.fill();ctx.stroke();
      ctx.textAlign='left';ctx.font='bold 13px sans-serif';ctx.fillStyle=ink;
    };
    if(phase&&referenceVisible){
      panel();
      // Preserve the reference circle/scale and the card bounds. In the
      // compact 2° example only, draw the three captions at legible CSS size.
      const exactSmallAngleCaption=viewport.width>=960&&u>=.75&&u<1&&
        viewport.observationFrameId===undefined&&params.mode==='pendulum-compare'&&
        params.initialAngleDeg===2&&params.lengthL===1&&params.gravityG===9.8&&
        params.massM===1&&params.dampingGamma===0&&params.driveAccelAmp===0;
      if(exactSmallAngleCaption)ctx.font='bold '+Math.max(13,13/u)+'px sans-serif';
      ctx.fillText('线性参考圆（归一化）',left+10,top+20);
      const cx=left+cardW/2,cy=top+92,rr=Math.min(48,cardW*.25);
      ctx.strokeStyle=guide;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(cx-rr-9,cy);ctx.lineTo(cx+rr+9,cy);ctx.stroke();
      ctx.strokeStyle=green;ctx.fillStyle=green;
      if(phase.radius>0){
        const x=cx+rr*phase.x/phase.radius,y=cy-rr*phase.y/phase.radius;
        ctx.beginPath();ctx.arc(cx,cy,rr,0,2*Math.PI);ctx.stroke();
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(x,y);ctx.stroke();
        ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x,cy);ctx.stroke();ctx.setLineDash([]);
        ctx.beginPath();ctx.arc(x,y,4,0,2*Math.PI);ctx.fill();ctx.beginPath();ctx.arc(x,cy,3,0,2*Math.PI);ctx.fill();
      }else{ctx.beginPath();ctx.arc(cx,cy,4,0,2*Math.PI);ctx.fill();}
      ctx.fillStyle=ink;ctx.font=(exactSmallAngleCaption?Math.max(12,12/u):12)+'px sans-serif';
      ctx.fillText('A = '+phase.radius.toFixed(3)+' m',left+10,top+151);
      ctx.fillText('X = Lθlin = '+phase.x.toFixed(3)+' m',left+10,top+169);
    }
    if(activeLayers.has('resonanceCurve')&&params.mode==='forced-resonance'&&cardW>=142&&(viewport.height>=300||standaloneCardFits)){
      panel();ctx.fillText('线性理论幅频响应',left+10,top+20);
      ctx.font='12px sans-serif';ctx.fillStyle=ink;
      const w0=computeNaturalOmega(params), gamma=effectiveDamping(params);
      const peak=computeTheoreticalResonanceOmega(params);
      const amp=computeLinearResponseAmplitude(params,params.driveOmega);
      if(gamma===0&&exactUndamped&&placedStockTheory){
        // Exact zero-state linear solution is finite at each shown time;
        // there is no finite periodic particular amplitude or measured peak.
        ctx.fillText('γ = 0，ωd = ω₀ = 3.000 rad/s',left+10,top+48);
        ctx.fillText('线性模型：无有限周期特解',left+10,top+72);
        ctx.fillText('θlin = (0.8/6) t sin(3t)',left+10,top+96);
        ctx.fillText('实际摆角由非线性方程积分',left+10,top+121);
      }else if(gamma===0){
        ctx.fillText('γ = 0：暂态不衰减',left+10,top+49);
        ctx.fillText('ωd = ω₀ 时非零驱动无有限峰',left+10,top+70);
        ctx.fillText(amp===null?'当前：无有限周期特解':'特解幅值 '+amp.toFixed(3)+' rad',left+10,top+93);
      }else{
        const x0=left+25,y0=top+135,ww=cardW-40,hh=92;
        const wMax=Math.max(w0*2,params.driveOmega*1.08,1);
        const maxAmp=computeLinearResponseAmplitude(params,peak)??0;
        const yScale=maxAmp>0?maxAmp:1;
        ctx.strokeStyle=guide;ctx.beginPath();ctx.moveTo(x0,y0-hh);ctx.lineTo(x0,y0);ctx.lineTo(x0+ww,y0);ctx.stroke();
        ctx.strokeStyle=blue;ctx.lineWidth=1.7;ctx.beginPath();
        const samples=Array.from({length:161},(_,i)=>i*wMax/160).concat([peak,params.driveOmega]).sort((a,b)=>a-b);
        samples.forEach((w,i)=>{
          const a=computeLinearResponseAmplitude(params,w)??0;
          const x=x0+w/wMax*ww,y=y0-a/yScale*hh;
          if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);
        });ctx.stroke();
        if(amp!==null){ctx.fillStyle=paper?'#b45309':'#fbbf24';ctx.beginPath();ctx.arc(x0+params.driveOmega/wMax*ww,y0-amp/yScale*hh,3.5,0,2*Math.PI);ctx.fill();}
        ctx.fillStyle=ink;ctx.font='11px sans-serif';
        ctx.fillText('A/rad',left+5,top+37);ctx.fillText(maxAmp.toFixed(2),left+3,top+52);
        ctx.fillText('0',x0-4,y0+13);ctx.textAlign='right';ctx.fillText(wMax.toFixed(1)+' ω/(rad/s)',left+cardW-7,y0+13);ctx.textAlign='left';
        ctx.fillText(peak===0?'最大值在零频（无正频峰）':'ω峰='+peak.toFixed(3)+' rad/s',left+10,top+169);
      }
    }
    ctx.restore();
    ctx.restore();
    if (ctx.canvas.dataset) {
      if (followReceipt) ctx.canvas.dataset.m11FollowCardLayout=JSON.stringify(followReceipt);
      else if (ctx.canvas.dataset.m11FollowCardLayout) delete ctx.canvas.dataset.m11FollowCardLayout;
    }
  },
  formatFormulas: (state, params) => {
    const w0=computeNaturalOmega(params), peak=computeTheoreticalResonanceOmega(params);
    const obs=computeObservables(state,params);
    const base={id:'pendulum-freq',label:'小角固有频率与周期',
      latex:'\\omega_0=\\sqrt{g/L},\\allowbreak\\; T_0=2\\pi/\\omega_0',
      substitutedLatex:'\\omega_0='+w0.toFixed(3)+'\\,\\mathrm{rad/s},\\allowbreak\\; T_0='+((2*Math.PI)/w0).toFixed(4)+'\\,\\mathrm s'};
    const equation={id:'pendulum-equation',label:'真实非线性角运动',
      latex:params.mode==='pendulum-compare'?'\\ddot\\theta+\\omega_0^2\\sin\\theta=0':params.mode==='damped-free'?'\\ddot\\theta+2\\gamma\\dot\\theta+\\omega_0^2\\sin\\theta=0':'\\ddot\\theta+2\\gamma\\dot\\theta+\\omega_0^2\\sin\\theta=a_d\\cos(\\omega_dt)',
      substitutedLatex:'\\theta='+obs.thetaDeg!.toFixed(2)+'^\\circ,\\allowbreak\\; \\theta_{\\rm lin}='+obs.thetaLinearDeg!.toFixed(2)+'^\\circ'};
    const energy={id:'pendulum-energy',label:'机械能、耗散与外力功',
      latex:params.mode==='pendulum-compare'?'E=E_0':params.mode==='damped-free'?'E+Q=E_0':'E+Q-W=E_0',
      substitutedLatex:'E='+obs.mechanicalEnergy!.toFixed(3)+',\\allowbreak\\; Q='+state.heatLostJ.toFixed(3)+',\\allowbreak\\; W='+state.driveWorkJ.toFixed(3)+'\\,\\mathrm J'};
    if(params.mode!=='forced-resonance')return [base,equation,energy];
    return [base,equation,{id:'linear-response',label:'线性特解（非非线性稳态实测）',
      latex:'A(\\omega_d)=\\allowbreak\\frac{a_d}{\\sqrt{(\\omega_0^2-\\omega_d^2)^2+(2\\gamma\\omega_d)^2}}',
      substitutedLatex:effectiveDamping(params)===0?'\\gamma=0,\\allowbreak\\ \\text{无吸引稳态}':peak===0?'\\omega_{\\rm peak}=0':'\\omega_{\\rm peak}='+peak.toFixed(3)+'\\,\\mathrm{rad/s}'},energy];
  }
});

export default mechShmResonancePlugin;
