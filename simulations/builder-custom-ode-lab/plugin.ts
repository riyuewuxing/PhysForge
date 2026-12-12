import {
  classroomMarkScale,
  createWorldMapper,
  defineSimulationPlugin,
  resolveAndDrawLabels,
  type CanvasLabel,
  type Viewport,
  type DiagramPrimitive,
  type ParamFieldSpec,
  type AnyParamFieldSpec,
  type TelemetryChannelSpec
} from '@physforge/sim-sdk';
import { customOdePresets } from './presets.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  stepCustomOde,
  keplerAcceleration,
  KEPLER_CORE_RADIUS,
  pendulumLength,
  type CustomOdeParams,
  type CustomOdeState
} from './engine.js';

const paramSchema: readonly ParamFieldSpec<CustomOdeParams>[] = [
  {
    key: 'template',
    kind: 'select',
    label: 'ODE / 拉格朗日模板',
    options: [
      { label: '自定义受驱阻尼振子 (RK4)', value: 'harmonic-custom' },
      { label: '自定义数学表达式 a(x,v,t)', value: 'custom-expr' },
      { label: '拉格朗日非线性单摆', value: 'lagrangian-pendulum' },
      { label: '二维开普勒万有引力 (辛积分)', value: 'kepler-2d' }
    ],
    defaultValue: 'custom-expr'
  },
  {
    key: 'exprText',
    kind: 'select',
    label: '加速度 a(x,v,t) · 白名单 AST',
    customTextMaxLength:256,
    options: [
      { label: 'Duffing 硬化振子 -(k*x + 2*x^3)/m - gamma*v + A*cos(w*t)', value: '-(k * x + 2 * x^3) / m - gamma * v + A * cos(w * t)' },
      { label: '范德波尔自激振荡 (1 - x^2)*v - k*x', value: '(1 - x^2) * v - k * x' },
      { label: '标准线性简谐 -(k/m)*x', value: '-(k / m) * x' },
      { label: '非线性软弹簧 -(k*x - 0.8*x^3)/m', value: '-(k * x - 0.8 * x^3) / m' }
    ],
    defaultValue: '-(k * x + 2 * x^3) / m - gamma * v + A * cos(w * t)'
  },
  { key: 'mass', kind: 'number', label: '质量 m', unit: 'kg', min: 0.2, max: 10, step: 0.2, defaultValue: 1 },
  { key: 'stiffness', kind: 'number', label: '劲度/引力强度 k/μ', min: 1, max: 40, step: 1, defaultValue: 8 },
  { key: 'damping', kind: 'number', label: '阻尼系数 γ', min: 0, max: 2, step: 0.01, defaultValue: 0.1 },
  { key: 'driveAmp', kind: 'number', label: '外驱幅值 A', min: 0, max: 5, step: 0.2, defaultValue: 2.0 },
  { key: 'driveOmega', kind: 'number', label: '驱动角频率 ω', unit: 'rad/s', min: 0.5, max: 8, step: 0.1, defaultValue: 2.8 },
  { key: 'initialPos', kind: 'number', label: '初位移 x₀ / r₀', unit: 'm', min: -2.5, max: 2.5, step: 0.1, defaultValue: 1.2 },
  { key: 'initialVel', kind: 'number', label: '初速度 v₀', unit: 'm/s', min: -4, max: 4, step: 0.1, defaultValue: 0 }
];

const channels:readonly TelemetryChannelSpec[]=[
  {key:'x',label:'位置 x',unit:'m',color:'#38bdf8'},
  {key:'v',label:'速度 v',unit:'m/s',color:'#f472b6'},
  {key:'theta',label:'摆角 θ',unit:'rad',color:'#38bdf8'},
  {key:'omega',label:'角速度 ω',unit:'rad/s',color:'#f472b6'},
  {key:'y',label:'位置 y',unit:'m',color:'#f472b6'},
  {key:'vx',label:'速度 vx',unit:'m/s',color:'#38bdf8'},
  {key:'vy',label:'速度 vy',unit:'m/s',color:'#f472b6'},
  {key:'speed',label:'速率',unit:'m/s',color:'#fbbf24'},
  {key:'energy',label:'机械能 E',unit:'J',color:'#4ade80'},
  {key:'kineticEnergy',label:'平动动能 K',unit:'J',color:'#4ade80'},
  {key:'angularMomentum',label:'角动量 Lz',unit:'kg·m²/s',color:'#fbbf24'}
];
function modeChannels(p:CustomOdeParams){
  const keys=p.template==='kepler-2d'?['x','y','vx','vy','speed','energy','angularMomentum']:p.template==='lagrangian-pendulum'?['theta','omega','energy']:p.template==='custom-expr'?['x','v','kineticEnergy']:['x','v','energy','kineticEnergy'];
  return keys.flatMap(key=>channels.filter(c=>c.key===key));
}
function modeFields(p:CustomOdeParams):readonly AnyParamFieldSpec[]{
  const pend=p.template==='lagrangian-pendulum',orbit=p.template==='kepler-2d',custom=p.template==='custom-expr';
  const keys=orbit?['template','stiffness','initialPos','initialVel','mass']:custom?['template','exprText','initialPos','initialVel','mass','stiffness','damping','driveAmp','driveOmega']:['template','stiffness','initialPos','initialVel','mass','damping','driveAmp','driveOmega'];
  return keys.flatMap<AnyParamFieldSpec>(key=>{
    const field=paramSchema.find(f=>f.key===key);
    if(!field)return [];
    if(field.kind!=='number')return [field];
    const labels:Record<string,{label:string;unit:string}>=pend?{
      stiffness:{label:'摆长参数 (L=0.1k，至少0.3 m)',unit:''},
      initialPos:{label:'初始摆角 θ₀',unit:'rad'},initialVel:{label:'初始角速度 ω₀',unit:'rad/s'},
      damping:{label:'角阻尼 γ',unit:'1/s'},driveAmp:{label:'角加速度驱动 A',unit:'rad/s²'}
    }:orbit?{stiffness:{label:'引力参数 μ',unit:'m³/s²'},initialPos:{label:'半径输入 |r₀|（至少0.4 m）',unit:'m'},initialVel:{label:'初始切向速度 vy₀',unit:'m/s'}}:custom?{stiffness:{label:'表达式系数 k',unit:''},damping:{label:'表达式系数 γ',unit:''},driveAmp:{label:'表达式系数 A',unit:''},driveOmega:{label:'表达式系数 w',unit:''}}:{stiffness:{label:'劲度系数 k',unit:'N/m'},damping:{label:'线性阻尼 γ',unit:'kg/s'},driveAmp:{label:'驱动力幅值 A',unit:'N'}};
    return [{...field,...labels[key]}];
  });
}
function axisNames(p:CustomOdeParams):[string,string]{
  return p.template==='kepler-2d'?['x (m)','y (m)']:p.template==='lagrangian-pendulum'?['θ (rad)','ω (rad/s)']:['x (m)','v (m/s)'];
}
interface PhaseBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}
// Initial display estimate, not a finite bound for forced or arbitrary ODEs.
function phaseBounds(p: CustomOdeParams): PhaseBounds {
  const m = Math.max(0.1, p.mass);
  const k = Math.max(0.5, p.stiffness);
  if (p.template === 'kepler-2d') {
    const r0 = Math.max(0.4, Math.abs(p.initialPos));
    const v0 = Math.abs(p.initialVel);
    const eps = 0.5 * v0 * v0 - k / r0;
    if (eps < -1e-3) {
      const a = -k / (2 * eps);
      const r2 = 2 * a - r0;
      if(r2>=KEPLER_CORE_RADIUS&&Math.max(r0,r2)<=20*r0){
      const b = Math.sqrt(r0 * r2);
      const rMax = Math.max(r0, r2);
      const pad = Math.max(0.24, rMax * 0.14);
      return {
        minX: -r2 - pad,
        maxX: r0 + pad,
        minY: -b - pad,
        maxY: b + pad
      };
      }
    }
    const rMax = Math.max(2.4, r0 * 1.55);
    return { minX: -rMax, maxX: rMax, minY: -rMax, maxY: rMax };
  }
  if (p.template === 'harmonic-custom') {
    const w0 = Math.sqrt(k / m);
    const xFree = Math.hypot(p.initialPos, p.initialVel / w0);
    const denom = Math.hypot(w0 * w0 - p.driveOmega * p.driveOmega, (p.damping * p.driveOmega) / m);
    const xForced = p.driveAmp > 0 ? (p.driveAmp / m) / Math.max(denom, 0.35 * w0 * w0) : 0;
    const xMax = Math.max(0.9, (xFree + xForced) * 1.15);
    const vMax = Math.max(1.4, (w0 * xFree + p.driveOmega * xForced) * 1.15);
    return { minX: -xMax, maxX: xMax, minY: -vMax, maxY: vMax };
  }
  if (p.template === 'lagrangian-pendulum') {
    const L = pendulumLength(p);
    const w0 = Math.sqrt(9.8 / L);
    const energySpeed = Math.sqrt(p.initialVel * p.initialVel + (2 * 9.8 / L) * (1 - Math.cos(p.initialPos)));
    const wForced = p.driveAmp > 0 ? p.driveAmp / Math.max(0.6, w0) : 0;
    const vMax = Math.max(1.8, (energySpeed + wForced) * 1.18);
    const xMax = Math.max(1.1, Math.min(Math.PI * 1.15, Math.max(Math.abs(p.initialPos), vMax / w0) * 1.15));
    return { minX: -xMax, maxX: xMax, minY: -vMax, maxY: vMax };
  }
  const wEff = Math.sqrt(k / m);
  const xBase = Math.max(1.35, Math.abs(p.initialPos) * 1.45 + (p.driveAmp > 0 ? 0.45 * p.driveAmp / Math.max(1, k / m) : 0));
  const vBase = Math.max(2.6, Math.abs(p.initialVel) * 1.35 + wEff * xBase * 0.85);
  return { minX: -xBase, maxX: xBase, minY: -vBase, maxY: vBase };
}
// Different physical dimensions need independent chart scales. This fixed
// display factor is not a new integration variable or a claim about the
// frequency of an arbitrary expression. Kepler remains spatially isotropic.
export function b5ChartOrdinateScale(p:CustomOdeParams):number{
  if(p.template==='kepler-2d')return 1;
  if(p.template==='lagrangian-pendulum')return Math.sqrt(9.8/pendulumLength(p));
  return Math.sqrt(Math.max(.5,p.stiffness)/Math.max(.1,p.mass));
}
export function b5ChartPoint(p:CustomOdeParams,x:number,y:number){
  return {x,y:y/b5ChartOrdinateScale(p)};
}
export type B5SafeRect={left:number;right:number;top:number;bottom:number};
export function b5DisplayBounds(p:CustomOdeParams,s?:CustomOdeState):PhaseBounds{
  const b=phaseBounds(p);
  if(s)for(const q of [...s.trail,{x:s.x,y:p.template==='kepler-2d'?s.y:s.vx}]){
    if(!Number.isFinite(q.x)||!Number.isFinite(q.y))continue;
    b.minX=Math.min(b.minX,q.x);b.maxX=Math.max(b.maxX,q.x);
    b.minY=Math.min(b.minY,q.y);b.maxY=Math.max(b.maxY,q.y);
  }
  return b;
}
export function b5ChartBounds(p:CustomOdeParams,s?:CustomOdeState):PhaseBounds{
  const b=b5DisplayBounds(p,s),factor=b5ChartOrdinateScale(p);
  return {...b,minY:b.minY/factor,maxY:b.maxY/factor};
}
export function fitB5Viewport(p:CustomOdeParams,s:CustomOdeState|undefined,v:Viewport,safe:B5SafeRect):Viewport|null{
  const b=b5ChartBounds(p,s),w=safe.right-safe.left,h=safe.bottom-safe.top;
  if(w<120||h<100)return null;
  const base=.24*Math.min(v.width,v.height),pad=Math.max(12,Math.min(w,h)*.045);
  const ppm=Math.min((w-2*pad)/Math.max(.4,b.maxX-b.minX),(h-2*pad)/Math.max(.4,b.maxY-b.minY));
  if(!(ppm>0&&base>0&&Number.isFinite(ppm)))return null;
  return {...v,scale:ppm/base,offsetX:(safe.left+safe.right)/2-.45*v.width-(b.minX+b.maxX)*ppm/2,offsetY:(safe.top+safe.bottom)/2-.5*v.height+(b.minY+b.maxY)*ppm/2};
}
export function b5BoundsFit(p:CustomOdeParams,s:CustomOdeState,v:Viewport,safe:B5SafeRect){
  const b=b5ChartBounds(p,s),m=createWorldMapper(v);
  return m.toX(b.minX)>=safe.left+4&&m.toX(b.maxX)<=safe.right-4&&m.toY(b.maxY)>=safe.top+4&&m.toY(b.minY)<=safe.bottom-4;
}
function computeB5DefaultView(p:CustomOdeParams,v:{width:number;height:number}){
  const vp={...v,scale:1,dpr:1,offsetX:0,offsetY:0};
  const next=fitB5Viewport(p,undefined,vp,{left:24,right:v.width-24,top:24,bottom:v.height-24})??vp;
  return {scale:next.scale,offsetRatioX:next.offsetX/Math.max(1,v.width),offsetRatioY:next.offsetY/Math.max(1,v.height)};
}
function niceTickStep(span: number): number {
  const raw = Math.max(1e-4, span / 5);
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * mag;
}
export const builderCustomOdeLabPlugin = Object.assign(defineSimulationPlugin<CustomOdeParams, CustomOdeState>({
  meta: {
    id: 'builder-custom-ode-lab',
    title: '通用微分方程与拉格朗日实验室 (B5)',
    textbookRef: '强基竞赛 & 高阶数值探究拓展',
    curriculumTags: ['科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  defaultView: {
    scale: (p, vp) => computeB5DefaultView(p, vp).scale,
    offsetRatioX: (p, vp) => computeB5DefaultView(p, vp).offsetRatioX,
    offsetRatioY: (p, vp) => computeB5DefaultView(p, vp).offsetRatioY
  },
  paramSchema,
  getParamFields:modeFields,
  getTelemetryChannels:modeChannels,
  presets: customOdePresets,
  engine: {
    createInitialState,
    step: stepCustomOde,
    computeObservables,
    checkInvariants
  },
  getForceVectors: (state, params) => {
    if (params.template === 'kepler-2d') {
      const a=keplerAcceleration(state.x,state.y,params);
      return [{
        id: 'kepler-gravity', label: 'F_g', origin: { x: state.x, y: state.y },
        force: { x: params.mass*a.x, y: params.mass*a.y }, color: '#fbbf24', category: 'gravity', unit: 'N'
      }];
    }
    // Phase-space ordinates are velocities, not physical y positions.
    return [];
  },
  layers: [
    { id: 'trajectory', label: '相空间 / 轨道轨迹', defaultVisible: true },
    { id: 'axes', label: '参考坐标与中心质点', defaultVisible: true }
  ],
  telemetryChannels:channels,
  getDirectScalarGroups:(p,v)=>{
    const bounds=b5ChartBounds(p),position={x:.60*bounds.minX,y:.66*bounds.maxY};
    const common={id:'b5-model-inputs',label:p.template==='kepler-2d'?'轨道初始参数':'方程参数',requiredLayer:'axes',position,
      keys:p.template==='kepler-2d'?['initialVel','stiffness','mass']:['mass','stiffness','damping','driveAmp','driveOmega']};
    if(v&&p.template==='harmonic-custom'&&v.width>=900&&v.width<=1040&&v.height>=450&&v.height<=550){
      const m=createWorldMapper(v),left=m.toX(bounds.minX),y=m.toY(position.y);
      if(left>=150&&m.toX(bounds.maxX)<=v.width-10&&y>=34&&y<v.height-50){
        const width=Math.min(180,Math.floor(left-20)),top=Math.max(5,Math.min(v.height-175,y+18));
        return [{...common,ownerLane:{x:Math.max(6,left-width-18),y,top,bottom:Math.min(v.height-5,top+168),editorWidth:width}}];
      }
    }
    return [common];
  },
  getControlHandles:(state,params)=>state.t===0?[{
    id:'initial-pos',
    label:params.template==='kepler-2d'?'初始半径':params.template==='lagrangian-pendulum'?'初始角相点':'初始相点',
    position:b5ChartPoint(params,state.x,params.template==='kepler-2d'?0:state.vx),
    handleKind:'point',color:'#38bdf8',requiredLayer:'axes',
    onDrag:(wp):Record<string,number>=>{if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {};if(params.template==='kepler-2d')return {initialPos:Math.round(Math.max(.4,Math.min(2.5,wp.x))*10)/10};return {initialPos:Math.round(Math.max(-2.5,Math.min(2.5,wp.x))*10)/10,initialVel:Math.round(Math.max(-4,Math.min(4,wp.y*b5ChartOrdinateScale(params)))*10)/10};}
  }]:[],
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'builder-custom-ode-lab',
      title: '通用 ODE 仿真实验',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<CustomOdeParams>
  },
  exportDiagramIR:(state,params)=>{
    const bounds=b5ChartBounds(params,state),factor=b5ChartOrdinateScale(params);
    const extent=Math.max(Math.abs(bounds.minX),Math.abs(bounds.maxX),Math.abs(bounds.minY),Math.abs(bounds.maxY))*1.12;
    const [xLabel,yLabel]=axisNames(params);
    const primitives:DiagramPrimitive[]=[
      {kind:'line',x1:-extent,y1:0,x2:extent,y2:0,dashed:true},
      {kind:'line',x1:0,y1:-extent,x2:0,y2:extent,dashed:true},
      {kind:'mathLabel',fontSize:16,x:extent*.88,y:-extent*.12,text:xLabel,align:'end'},
      {kind:'mathLabel',fontSize:16,x:extent*.08,y:extent*.88,text:yLabel,align:'start'}
    ];
    if(params.template==='kepler-2d')primitives.push({kind:'circle',cx:0,cy:0,r:KEPLER_CORE_RADIUS,fill:true});
    if(params.template!=='kepler-2d'){
      // DiagramIR is a drawing coordinate system, with the original physical
      // tick values restored explicitly, not an exported normalized velocity.
      const stepX=niceTickStep(2*extent),stepY=niceTickStep(2*extent*factor);
      for(let x=Math.ceil(-extent/stepX)*stepX;x<extent*.80;x+=stepX){
        if(Math.abs(x)<1e-6)continue;
        primitives.push({kind:'line',x1:x,y1:-extent*.025,x2:x,y2:extent*.025},{kind:'mathLabel',fontSize:16,x,y:-extent*.10,text:String(Number(x.toPrecision(5))),align:'middle'});
      }
      for(let y=Math.ceil(-extent*factor/stepY)*stepY;y<extent*.80*factor;y+=stepY){
        if(Math.abs(y)<1e-6)continue;
        const py=y/factor;
        primitives.push({kind:'line',x1:-extent*.025,y1:py,x2:extent*.025,y2:py},{kind:'mathLabel',fontSize:16,x:-extent*.05,y:py,text:String(Number(y.toPrecision(5))),align:'end'});
      }
    }
    if(state.trail.length>=2)primitives.push({kind:'trajectory',points:state.trail.map(q=>b5ChartPoint(params,q.x,q.y))});
    const point=b5ChartPoint(params,state.x,params.template==='kepler-2d'?state.y:state.vx);
    primitives.push({kind:'circle',cx:point.x,cy:point.y,r:.08,fill:true});
    return {width:720,height:440,viewBox:{minX:-extent,minY:-extent,maxX:extent,maxY:extent},title:params.template==='kepler-2d'?'二维轨道图（等比例）':'微分方程相轨迹（横纵轴独立刻度）',primitives};
  },
  formatFormulas:(s,p)=>{
    const o=computeObservables(s,p),orbit=p.template==='kepler-2d',pend=p.template==='lagrangian-pendulum',custom=p.template==='custom-expr';
    const latex=orbit?String.raw`\ddot{\mathbf r}=-\mu\mathbf r/\max(r,R)^3,\ R=0.2\,\mathrm m`:pend?String.raw`\ddot\theta=-\frac{g}{L}\sin\theta-\gamma\dot\theta+A\cos(wt)`:custom?String.raw`\ddot x=f(x,v,t)`:String.raw`m\ddot x=-kx-\gamma v+A\cos(wt)`;
    const substitutedLatex=orbit?`x=${s.x.toFixed(3)},\\ y=${s.y.toFixed(3)},\\ v_y=${s.vy.toFixed(3)}`:pend?`\\theta=${s.x.toFixed(3)},\\ \\omega=${s.vx.toFixed(3)},\\ L=${pendulumLength(p).toFixed(2)}`:`x=${s.x.toFixed(3)},\\ v=${s.vx.toFixed(3)}`;
    const result=[{id:'ode-formula',label:s.formulaError?'求解停止：'+s.formulaError:custom?'a = '+p.exprText:orbit?'外部反平方 · 内部均匀球':'微分方程 · RK4',latex,substitutedLatex}];
    if(custom)result.push({id:'ode-energy',label:'任意加速度未定义机械势能；仅显示动能',latex:String.raw`K=\frac12mv^2`,substitutedLatex:`K=${o.kineticEnergy!.toFixed(3)}\\,\\mathrm J`});
    else result.push({id:'ode-energy',label:'机械能（仅无驱无阻尼系统守恒）',latex:orbit?String.raw`E=\frac12m(v_x^2+v_y^2)+U(r)`:pend?String.raw`E=\frac12mL^2\omega^2+mgL(1-\cos\theta)`:String.raw`E=\frac12mv^2+\frac12kx^2`,substitutedLatex:`E=${o.energy!.toFixed(3)}\\,\\mathrm J`});
    return result;
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    const m = createWorldMapper(viewport);
    const ordinateScale=b5ChartOrdinateScale(params);
    const paper = viewport.theme === 'projector';
    // In a UHD projection the text already tracks the teaching viewport.
    // Keep the axes and physical trace in proportion to it: a 1 px grid
    // under 40 px numerals virtually disappears from the back of the room.
    // Leave compact screens, the print viewport and the world mapping alone.
    const gridInk = Math.max(1, Math.min(viewport.width / 1600, viewport.height / 900));
    const mark = Math.max(classroomMarkScale(viewport.width, viewport.height), Math.min(viewport.width / 1200, viewport.height / 675));
    const toScr = (wx: number, wy: number) => {
      const point = m.toScreen(wx, wy/ordinateScale);
      return { sx: point.x, sy: point.y };
    };
    const bounds = b5DisplayBounds(params,state);
    const labels: CanvasLabel[] = [];
    // Preserve the existing classroom typography and physical labels.
    const textScale = Math.max(mark, Math.min(viewport.width / 1024, viewport.height / 571));
    const axisFontPx = Math.round(12 * textScale);
    const tickFontPx = Math.round(10.5 * textScale);
    const axisFont = `600 ${axisFontPx}px system-ui, -apple-system, sans-serif`;
    const tickFont = `500 ${tickFontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
    const inkColor = paper ? '#1e293b' : '#e2e8f0';
    const mutedColor = paper ? '#64748b' : '#94a3b8';
    const gridColor = paper ? 'rgba(100, 116, 139, 0.16)' : 'rgba(148, 163, 184, 0.12)';
    const axisStroke = paper ? 'rgba(51, 65, 85, 0.55)' : 'rgba(148, 163, 184, 0.48)';
    const labelBg = paper ? 'rgba(248, 250, 252, 0.82)' : 'rgba(15, 23, 42, 0.72)';

    if (activeLayers.has('axes')) {
      ctx.save();
      // On large boards the old ±1 / ±5-only grid left a whole initial
      // turning point between the last tick and the axis arrow. Add readable
      // divisions in physical units only when both label lanes have space.
      const divisions = gridInk >= 1.5 ? 2 : 1;
      const xStep = niceTickStep((bounds.maxX - bounds.minX) / divisions);
      const yStep = niceTickStep((bounds.maxY - bounds.minY) / divisions);
      const xStart = Math.ceil(bounds.minX / xStep) * xStep;
      const yStart = Math.ceil(bounds.minY / yStep) * yStep;

      // Subtle reference grid lines inside phase/orbit bounds
      // In a large projection distinguish position and velocity
      // graduations just as the two recorder channels do. Signs, values
      // and units remain explicit; colour is never the only cue.
      const xInk = paper ? '#075985' : '#7dd3fc';
      const yInk = paper ? '#9d174d' : '#f9a8d4';
      const wide = divisions > 1;
      ctx.strokeStyle = wide ? (paper ? 'rgba(2, 132, 199, .21)' : 'rgba(56, 189, 248, .18)') : gridColor;
      ctx.lineWidth = wide ? textScale : gridInk;
      ctx.beginPath();
      for (let gx = xStart; gx <= bounds.maxX + 1e-6; gx += xStep) {
        if (Math.abs(gx) < 1e-6) continue;
        const pTop = toScr(gx, bounds.maxY);
        const pBot = toScr(gx, bounds.minY);
        ctx.moveTo(pTop.sx, pTop.sy);
        ctx.lineTo(pBot.sx, pBot.sy);
      }
      if (wide) {
        ctx.stroke();
        ctx.beginPath();
        ctx.strokeStyle = paper ? 'rgba(190, 24, 93, .19)' : 'rgba(244, 114, 182, .16)';
      }
      for (let gy = yStart; gy <= bounds.maxY + 1e-6; gy += yStep) {
        if (Math.abs(gy) < 1e-6) continue;
        const pLeft = toScr(bounds.minX, gy);
        const pRight = toScr(bounds.maxX, gy);
        ctx.moveTo(pLeft.sx, pLeft.sy);
        ctx.lineTo(pRight.sx, pRight.sy);
      }
      ctx.stroke();

      // Preserve minor divisions on wide plotting paper. Use 4 intervals
      // for a 2× decade, 5 for 1× and 5×: the small divisions therefore
      // remain decimal physical units (e.g. 0.1 m vs 0.5 m/s here).
      if (wide) {
        ctx.save();
        ctx.strokeStyle = paper ? 'rgba(71, 85, 105, .13)' : 'rgba(203, 213, 225, .11)';
        ctx.lineWidth = .65 * textScale;
        ctx.beginPath();
        function minor(horizontal: boolean, step: number, min: number, max: number) {
          const n = Math.round(step / 10 ** Math.floor(Math.log10(step))) === 2 ? 4 : 5;
          const dx = step / n;
          if (m.len(horizontal ? dx : dx / ordinateScale) < 12 * textScale) return;
          const first = Math.ceil(min / dx), last = Math.floor(max / dx);
          if (!Number.isSafeInteger(first) || !Number.isSafeInteger(last) || last - first > 64) return;
          for (let i = first; i <= last; i++) {
            if (i % n === 0) continue;
            const a = horizontal ? toScr(i * dx, bounds.minY) : toScr(bounds.minX, i * dx);
            const b = horizontal ? toScr(i * dx, bounds.maxY) : toScr(bounds.maxX, i * dx);
            ctx.moveTo(a.sx, a.sy);
            ctx.lineTo(b.sx, b.sy);
          }
        }
        minor(true, xStep, bounds.minX, bounds.maxX);
        minor(false, yStep, bounds.minY, bounds.maxY);
        ctx.stroke();
        ctx.restore();
      }

      // Primary coordinate axes with arrowheads
      const left = toScr(bounds.minX, 0);
      const right = toScr(bounds.maxX, 0);
      const bottom = toScr(0, bounds.minY);
      const top = toScr(0, bounds.maxY);
      ctx.strokeStyle = axisStroke;
      ctx.lineWidth = Math.max(1.2, 1.3 * mark);
      ctx.beginPath();
      ctx.moveTo(left.sx, left.sy);
      ctx.lineTo(right.sx, right.sy);
      ctx.moveTo(bottom.sx, bottom.sy);
      ctx.lineTo(top.sx, top.sy);
      ctx.stroke();

      // Axis arrows
      const arrowSize = 6 * mark;
      ctx.fillStyle = axisStroke;
      ctx.beginPath();
      ctx.moveTo(right.sx + 2, right.sy);
      ctx.lineTo(right.sx - arrowSize, right.sy - arrowSize * 0.55);
      ctx.lineTo(right.sx - arrowSize, right.sy + arrowSize * 0.55);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(top.sx, top.sy - 2);
      ctx.lineTo(top.sx - arrowSize * 0.55, top.sy + arrowSize);
      ctx.lineTo(top.sx + arrowSize * 0.55, top.sy + arrowSize);
      ctx.closePath();
      ctx.fill();

      // Tick marks & numeric labels along axes
      const fmtTick = (v: number) => (Math.abs(v) >= 10 ? v.toFixed(0) : Number(v.toFixed(2)).toString());
      for (let gx = xStart; gx <= bounds.maxX + 1e-6; gx += xStep) {
        if (Math.abs(gx) < 1e-6) continue;
        const pt = toScr(gx, 0);
        if (m.len(xStep) < 28 * mark) continue;
        ctx.beginPath();
        ctx.moveTo(pt.sx, pt.sy - 3 * mark);
        ctx.lineTo(pt.sx, pt.sy + 3 * mark);
        ctx.stroke();
        labels.push({
          id: `tick-x-${gx.toFixed(3)}`,
          x: pt.sx,
          y: pt.sy + 12 * textScale,
          text: fmtTick(gx),
          color: wide ? xInk : mutedColor,
          font: tickFont
        });
      }
      for (let gy = yStart; gy <= bounds.maxY + 1e-6; gy += yStep) {
        if (Math.abs(gy) < 1e-6) continue;
        const pt = toScr(0, gy);
        if (m.len(yStep/ordinateScale) < 24 * mark) continue;
        ctx.beginPath();
        ctx.moveTo(pt.sx - 3 * mark, pt.sy);
        ctx.lineTo(pt.sx + 3 * mark, pt.sy);
        ctx.stroke();
        labels.push({
          id: `tick-y-${gy.toFixed(3)}`,
          x: pt.sx - 16 * textScale,
          y: pt.sy,
          text: fmtTick(gy),
          color: wide ? yInk : mutedColor,
          font: tickFont
        });
      }

      const [xl, yl] = axisNames(params);
      labels.push(
        {
          id: 'axis-x-title',
          x: right.sx - 18 * textScale,
          y: right.sy - 14 * textScale,
          text: xl,
          color: wide ? xInk : inkColor,
          font: axisFont,
          bgColor: labelBg
        },
        {
          id: 'axis-y-title',
          x: top.sx + 28 * textScale,
          y: top.sy + 12 * textScale,
          text: params.template==='kepler-2d'?yl:yl+' · 独立刻度',
          color: wide ? yInk : inkColor,
          font: axisFont,
          bgColor: labelBg
        }
      );
      ctx.restore();
    }

    if (activeLayers.has('trajectory') && state.trail.length >= 2) {
      ctx.save();
      const trajColor = paper ? '#0284c7' : '#38bdf8';
      ctx.strokeStyle = trajColor;
      ctx.lineWidth = Math.max(2, 2.2 * mark);
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      if (!paper) {
        ctx.shadowColor = 'rgba(56, 189, 248, 0.35)';
        ctx.shadowBlur = 8 * mark;
      }
      ctx.beginPath();
      state.trail.forEach((pt, idx) => {
        const p = toScr(pt.x, pt.y);
        if (idx === 0) ctx.moveTo(p.sx, p.sy);
        else ctx.lineTo(p.sx, p.sy);
      });
      ctx.stroke();
      ctx.restore();
    }

    const cur =
      params.template === 'kepler-2d' ? toScr(state.x, state.y) : toScr(state.x, state.vx);
    ctx.save();
    if (params.template === 'kepler-2d') {
      const origin = m.toScreen(0, 0);
      const coreR = m.len(KEPLER_CORE_RADIUS);
      if (!paper) {
        const glow = ctx.createRadialGradient(origin.x, origin.y, coreR * 0.2, origin.x, origin.y, coreR * 2.4);
        glow.addColorStop(0, 'rgba(251, 191, 36, 0.55)');
        glow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(origin.x, origin.y, coreR * 2.4, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = paper ? '#d97706' : '#fbbf24';
      ctx.beginPath();
      ctx.arc(origin.x, origin.y, coreR, 0, Math.PI * 2);
      ctx.fill();
      if (activeLayers.has('axes')) {
        labels.push({
          id: 'kepler-center-label',
          x: origin.x,
          y: origin.y + coreR + 13 * textScale,
          text: `中心体 (R=${KEPLER_CORE_RADIUS}m)`,
          color: paper ? '#92400e' : '#fcd34d',
          font: tickFont,
          bgColor: labelBg
        });
      }
    }
    const pointR = 6.5 * mark;
    const dotFill = paper ? '#be185d' : '#f472b6';
    if (!paper) {
      ctx.shadowColor = 'rgba(244, 114, 182, 0.65)';
      ctx.shadowBlur = 12 * mark;
    }
    ctx.fillStyle = dotFill;
    ctx.beginPath();
    ctx.arc(cur.sx, cur.sy, pointR, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.5, 1.6 * mark);
    ctx.stroke();

    // Live state badge for the moving phase/orbital point
    const stateTag =
      params.template === 'kepler-2d'
        ? `(${state.x.toFixed(2)}, ${state.y.toFixed(2)})`
        : params.template === 'lagrangian-pendulum'
          ? `θ=${state.x.toFixed(2)}, ω=${state.vx.toFixed(2)}`
          : `x=${state.x.toFixed(2)}, v=${state.vx.toFixed(2)}`;
    labels.push({
      id: 'phase-point-readout',
      x: cur.sx + pointR + 48 * textScale,
      y: cur.sy - pointR - 10 * textScale,
      text: stateTag,
      color: paper ? '#9d174d' : '#f9a8d4',
      font: tickFont,
      bgColor: labelBg
    });
    ctx.restore();

    // The shared resolver defaults to a fixed 22px box. At large sizes
    // reserve actual measured ink in the same collision-placement pass.
    if (textScale > 1) {
      ctx.save();
      for (const label of labels) {
        ctx.font = label.font ?? axisFont;
        ctx.textBaseline = 'middle';
        const ink = ctx.measureText(label.text);
        label.height = Math.max(22, 2 * Math.max(ink.actualBoundingBoxAscent, ink.actualBoundingBoxDescent) + 8 * textScale);
      }
      ctx.restore();
    }
    resolveAndDrawLabels(ctx, labels, viewport.width, viewport.height, viewport.hostLabelObstacles ?? []);
  }
}),{b5DisplayBounds,b5ChartBounds,b5ChartOrdinateScale,fitB5Viewport,b5BoundsFit});

export default builderCustomOdeLabPlugin;
