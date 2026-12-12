import type { LiveFormulaSpec } from '@physforge/sim-sdk';
import { classroomMarkScale, createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, resolveLabelBoxes, type CanvasLabel, type ControlHandle, type DiagramPrimitive, type LabelObstacle, type ParamFieldSpec, type TelemetryChannelSpec, type Viewport } from '@physforge/sim-sdk';
import { electrostaticPresets } from './presets.js';
import { pointChargePotentialProfile } from './potentialProfile.js';
import {
  checkInvariants,
  computeObservables,
  createInitialState,
  evalPointChargePotentialAndField,
  extractElectrostaticIsolines,
  solveThreePointUniformField,
  stepElectrostatic,
  traceFieldLines,
  type ElectrostaticParams,
  type ElectrostaticState
} from './engine.js';

const PROBE_RATIO_STEP = .1;
const INITIAL_VY_STEP_MPS = .1;

const paramSchema: readonly ParamFieldSpec<ElectrostaticParams>[] = [
  {
    key: 'mode',
    kind: 'select',
    label: '静电场模型',
    defaultValue: 'dipole-point-charges',
    options: [
      { value: 'dipole-point-charges', label: '双点电荷叠加静电场' },
      { value: 'uniform-three-point', label: '匀强场三点等分求 E' },
      { value: 'deflection-tube', label: '先加速后偏转极板' }
    ]
  },
  { key: 'q1MicroC', kind: 'number', label: '源电荷 q₁', unit: 'μC', min: -5, max: 5, step: 0.5, defaultValue: 3 },
  { key: 'q2MicroC', kind: 'number', label: '源电荷 q₂', unit: 'μC', min: -5, max: 5, step: 0.5, defaultValue: -3 },
  { key: 'x1', kind: 'number', label: 'q₁ 位置 x₁', unit: 'm', min: -2.2, max: -0.3, step: 0.1, defaultValue: -1.2 },
  { key: 'x2', kind: 'number', label: 'q₂ 位置 x₂', unit: 'm', min: 0.3, max: 2.2, step: 0.1, defaultValue: 1.2 },
  { key: 'testChargeRatio', kind: 'number', label: '试探荷质比 q/m', unit: '', min: -2, max: 2, step: PROBE_RATIO_STEP, defaultValue: 0.4 },
  { key: 'v0x', kind: 'number', label: '试探初速 vx₀', unit: 'm/s', min: -4, max: 5, step: 0.2, defaultValue: 2.2 },
  { key: 'v0y', kind: 'number', label: '试探初速 vy₀', unit: 'm/s', min: -3, max: 3, step: INITIAL_VY_STEP_MPS, defaultValue: 0.2 },
  { key: 'startY', kind: 'number', label: '试探入射高度 y₀', unit: 'm', min: -1.6, max: 1.6, step: 0.1, defaultValue: 0.9 },

  { key: 'uAccelV', kind: 'number', label: '加速电压 U₁', unit: 'V', min: 4, max: 32, step: 2, defaultValue: 16 },
  { key: 'uDeflectV', kind: 'number', label: '偏转电压 U₂', unit: 'V', min: -16, max: 16, step: 1, defaultValue: 8 },
  { key: 'phiA', kind: 'number', label: 'A点电势 φA', unit: 'V', min: -10, max: 10, step: 1, defaultValue: 0 },
  { key: 'phiB', kind: 'number', label: 'B点电势 φB', unit: 'V', min: -10, max: 12, step: 1, defaultValue: 4 },
  { key: 'phiC', kind: 'number', label: 'C点电势 φC', unit: 'V', min: -10, max: 20, step: 1, defaultValue: 12 }
];


const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "two-charge-potential",
    "title": "软化点电荷归一化电势（无穷远零势）",
    "latex": "\\varphi^*=\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=q1MicroC}{q_1^*}}}{\\sqrt{r_1^2+\\delta^2}}+\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=q2MicroC}{q_2^*}}}{\\sqrt{r_2^2+\\delta^2}}",
    "bindings": [
      {
        "tokenKey": "q1MicroC",
        "paramKey": "q1MicroC",
        "label": "源电荷 q₁",
        "unit": "μC",
        "min": -5,
        "max": 5,
        "step": 0.5,
        "precision": 2
      },
      {
        "tokenKey": "q2MicroC",
        "paramKey": "q2MicroC",
        "label": "源电荷 q₂",
        "unit": "μC",
        "min": -5,
        "max": 5,
        "step": 0.5,
        "precision": 2
      }
    ],
    "when": {
      "mode": [
        "dipole-point-charges"
      ]
    }
  },
  {
    "id": "three-point-field",
    "title": "匀强电场三点电势差的两个线性约束",
    "latex": "\\begin{aligned}\\mathbf E\\cdot\\overrightarrow{AB}&=\\htmlClass{pf-live-var}{\\htmlData{param=phiA}{\\varphi_A}}-\\htmlClass{pf-live-var}{\\htmlData{param=phiB}{\\varphi_B}}\\\\\\mathbf E\\cdot\\overrightarrow{AC}&=\\varphi_A-\\htmlClass{pf-live-var}{\\htmlData{param=phiC}{\\varphi_C}}\\end{aligned}",
    "bindings": [
      {
        "tokenKey": "phiA",
        "paramKey": "phiA",
        "label": "A点电势 φA",
        "unit": "V",
        "min": -10,
        "max": 10,
        "step": 1,
        "precision": 1
      },
      {
        "tokenKey": "phiB",
        "paramKey": "phiB",
        "label": "B点电势 φB",
        "unit": "V",
        "min": -10,
        "max": 12,
        "step": 1,
        "precision": 1
      },
      {
        "tokenKey": "phiC",
        "paramKey": "phiC",
        "label": "C点电势 φC",
        "unit": "V",
        "min": -10,
        "max": 20,
        "step": 1,
        "precision": 1
      }
    ],
    "when": {
      "mode": [
        "uniform-three-point"
      ]
    }
  },
  {
    "id": "deflection-acceleration",
    "title": "偏转极板内的横向加速度",
    "latex": "a_y=\\htmlClass{pf-live-var}{\\htmlData{param=testChargeRatio}{\\frac qm}}\\frac{\\htmlClass{pf-live-var}{\\htmlData{param=uDeflectV}{U_2}}}{d}",
    "bindings": [
      {
        "tokenKey": "testChargeRatio",
        "paramKey": "testChargeRatio",
        "label": "试探荷质比 q/m",
        "unit": "",
        "min": -2,
        "max": 2,
        "step": PROBE_RATIO_STEP,
        "precision": 2
      },
      {
        "tokenKey": "uDeflectV",
        "paramKey": "uDeflectV",
        "label": "偏转电压 U₂",
        "unit": "V",
        "min": -16,
        "max": 16,
        "step": 1,
        "precision": 1
      }
    ],
    "when": {
      "mode": [
        "deflection-tube"
      ]
    }
  }
];
// This exact classroom charge pair remains the same lesson while a source
// is dragged. Other point-charge pairs and modes retain their display rules.
function isOppositeStockPair(p: ElectrostaticParams): boolean {
  return p.mode === 'dipole-point-charges' && p.q1MicroC === 3 && p.q2MicroC === -3;
}

function isEqualStockPair(p: ElectrostaticParams): boolean {
  return p.mode === 'dipole-point-charges' && p.q1MicroC === 3 && p.q2MicroC === 3;
}

function snapParam(value:number,min:number,max:number,step:number,digits:number):number{
  const bounded=Math.max(min,Math.min(max,value));
  return Number((min+Math.round((bounded-min)/step)*step).toFixed(digits));
}

// The displayed v0 arrow is a 0.18 s displacement equivalent, not a spatial
// trajectory segment. Dragging its tip maps back to the exact velocity inputs.
const INITIAL_VELOCITY_ARROW_SECONDS=0.18;
function usesStockChargeCaptions(p: ElectrostaticParams): boolean {
  return isOppositeStockPair(p) || isEqualStockPair(p);
}

// Static geometry is independent of simulation time and particle initial conditions.
let contourCache:{key:string;value:ReturnType<typeof extractElectrostaticIsolines>}|null=null;
let lineCache:{key:string;value:ReturnType<typeof traceFieldLines>}|null=null;
function fieldKey(p:ElectrostaticParams){
  return JSON.stringify(p.mode==='uniform-three-point'?[p.mode,p.phiA,p.phiB,p.phiC]:
    [p.mode,p.q1MicroC,p.q2MicroC,p.x1,p.x2]);
}
function contoursFor(p:ElectrostaticParams){
  const key=fieldKey(p);
  if(contourCache?.key!==key)contourCache={key,value:extractElectrostaticIsolines(p)};
  return contourCache.value;
}
// Canvas dash phase restarts at every moveTo. Join only adjacent sampled
// edges within a single potential level. Cache immutable contour topology;
// the physics and the previously signed native SVG branch remain untouched.
type ContourPoint = {x:number;y:number};
type ContourSegment = {a:ContourPoint;b:ContourPoint};
const contourChainsCache = new WeakMap<readonly ContourSegment[], readonly (readonly ContourPoint[])[]>();
export function liveEquipotentialChains(edges: readonly ContourSegment[]): readonly (readonly ContourPoint[])[] {
  const cached=contourChainsCache.get(edges);if(cached)return cached;
  const key=(p:ContourPoint)=>p.x.toFixed(8)+','+p.y.toFixed(8);
  const adj=new Map<string,number[]>(),seen=new Set<number>(),chains:ContourPoint[][]=[];
  edges.forEach((edge,i)=>{for(const p of [edge.a,edge.b]){
    const k=key(p),links=adj.get(k)??[];links.push(i);adj.set(k,links);
  }});
  const trace=(i:number,start:ContourPoint)=>{
    let current=start,j=i;const chain=[start];
    while(!seen.has(j)){
      seen.add(j);const edge=edges[j]!;
      current=key(edge.a)===key(current)?edge.b:edge.a;chain.push(current);
      const links=adj.get(key(current))??[];
      if(links.length!==2)break;
      const next=links.find(n=>!seen.has(n));if(next===undefined)break;j=next;
    }
    chains.push(chain);
  };
  edges.forEach((edge,i)=>{if(seen.has(i))return;
    if(adj.get(key(edge.a))?.length!==2)trace(i,edge.a);
    else if(adj.get(key(edge.b))?.length!==2)trace(i,edge.b);
  });
  edges.forEach((edge,i)=>{if(!seen.has(i))trace(i,edge.a);});
  contourChainsCache.set(edges,chains);return chains;
}
function linesFor(p:ElectrostaticParams){
  const key=fieldKey(p);
  if(lineCache?.key!==key)lineCache={key,value:traceFieldLines(p)};
  return lineCache.value;
}
// Forecast only the representative stock teaching segment for stable label
// clearance. This does not drive the actual simulation or draw a fake trail.
let equalPathCache:{key:string;points:{x:number;y:number}[]}|null=null;
function equalTeachingPath(p:ElectrostaticParams):readonly {x:number;y:number}[]{
  if(!isEqualStockPair(p)||p.testChargeRatio!==-.4||p.v0x!==2||p.v0y!==-.3||p.startY!==1||p.x1!==-1.2||p.x2!==1.2)return [];
  const key=JSON.stringify([p.x1,p.x2,p.q1MicroC,p.q2MicroC,p.startY,p.v0x,p.v0y,p.testChargeRatio]);
  if(equalPathCache?.key!==key){
    let state=createInitialState(p);const points=[{x:state.px,y:state.py}];
    for(let i=0;i<106;i++){state=stepElectrostatic(state,p,.025).nextState;points.push({x:state.px,y:state.py});}
    equalPathCache={key,points};
  }
  return equalPathCache.points;
}
const allChannels:readonly TelemetryChannelSpec[]=[
  {key:'phi',label:'所在处电势 φ',unit:'V',color:'#fbbf24'},
  {key:'eMag',label:'场强大小 |E|',unit:'V/m',color:'#38bdf8'},
  {key:'ek',label:'动能（单位质量模型）',unit:'J',color:'#4ade80'},
  {key:'totalEnergy',label:'总能量 K+qφ',unit:'J',color:'#f472b6'},
  {key:'py',label:'有向偏转 y',unit:'m',color:'#38bdf8'},
  {key:'vy',label:'横向速度 vy',unit:'m/s',color:'#f472b6'},
  {key:'tubeWork',label:'板内电场功 W',unit:'J',color:'#fbbf24'}
];
// Compact Web only: the passive field magnitude needs a stable lane above the
// particle-local charge editor. Keep the authored field arrow, other label
// positions and the independent desktop / standalone label resolver intact.
function drawCompactUniformFieldReadout(
  ctx: CanvasRenderingContext2D, labels: CanvasLabel[], v: Viewport, obstacles: LabelObstacle[],
): boolean {
  const canvas=ctx.canvas;
  if(canvas?.dataset?.testid!=='simulation-canvas'||v.width<280||v.width>500||v.height<650)return false;
  const app=canvas.closest('[data-testid="app-shell"][data-app-mode="studio"]');
  if(!app)return false;
  if(labels.some(label=>label.bgColor)||!labels.some(label=>label.id==='uniform-field-vector'))return false;

  ctx.save();
  const legacy=resolveLabelBoxes(labels,(text,font)=>{
    ctx.font=font??'600 13px system-ui, sans-serif';
    return ctx.measureText(text).width;
  },v.width,v.height,obstacles);
  const field=legacy.find(label=>label.id==='uniform-field-vector');
  if(!field){ctx.restore();return false;}
  const rail={...field,x:v.width/2,y:Math.max(31,Math.min(80,v.height*.12))};
  const overlapsRail=(box:LabelObstacle):boolean=>
    Math.abs(rail.x-box.x)*2<rail.width+box.width+10 &&
    Math.abs(rail.y-box.y)*2<rail.height+box.height+10;
  const canvasRect=canvas.getBoundingClientRect();
  const chargeOwner=app.querySelector<HTMLButtonElement>('[data-testid="direct-scalar-test-charge-ratio"]');
  const editorId=chargeOwner?.getAttribute('aria-expanded')==='true'?chargeOwner.getAttribute('aria-controls'):null;
  const editor=editorId?canvas.ownerDocument.getElementById(editorId):null;
  const ownerOccludes=[chargeOwner,editor].some(el=>{
    if(!el||!canvasRect.width||!canvasRect.height)return false;
    const r=el.getBoundingClientRect();
    return r.width>0&&r.height>0&&overlapsRail({
      x:(r.left+r.width/2-canvasRect.left)*v.width/canvasRect.width,
      y:(r.top+r.height/2-canvasRect.top)*v.height/canvasRect.height,
      width:r.width*v.width/canvasRect.width,height:r.height*v.height/canvasRect.height,
    });
  });
  if(ownerOccludes||obstacles.some(overlapsRail)||legacy.some(box=>box!==field&&overlapsRail(box))){
    ctx.restore();return false;
  }
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const label of legacy){
    const placed=label===field?rail:label;
    ctx.font=placed.font??'600 13px system-ui, sans-serif';
    ctx.fillStyle=placed.color;
    ctx.fillText(placed.text,placed.x,placed.y);
  }
  ctx.restore();
  return true;
}

export const emElectrostaticFieldPlugin = Object.assign(defineSimulationPlugin<ElectrostaticParams, ElectrostaticState>({
  meta: {
    id: 'em-electrostatic-field',
    title: '多点电荷静电场、等势面与粒子偏转 (E01)',
    textbookRef: '人教版 必修第三册 第九、十章',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  defaultView: { scale: p=>p.mode==='deflection-tube'?0.82:0.85, offsetRatioX: -0.04,offsetRatioY:-0.10 },
  paramSchema,
  getParamFields:p=>{
    const keys=p.mode==='dipole-point-charges'?['mode','q1MicroC','q2MicroC','testChargeRatio','x1','x2','v0x','v0y','startY']:
      p.mode==='uniform-three-point'?['mode','phiA','phiB','phiC','testChargeRatio','v0x','v0y','startY']:
      ['mode','uAccelV','uDeflectV','testChargeRatio'];
    return keys.flatMap(key=>paramSchema.filter(f=>f.key===key).map(f=>f.key==='testChargeRatio'?
      {...f,label:p.mode==='dipole-point-charges'?'归一化荷质比 η':'荷质比 q/m',unit:p.mode==='dipole-point-charges'?'':'C/kg'}:f));
  },
  presets: electrostaticPresets,
  engine: {
    createInitialState,
    step: stepElectrostatic,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'equipotentials', label: '等势线（虚线）', defaultVisible: true },
    { id: 'fieldLines', label: '电场线及电场方向', defaultVisible: true },
    { id: 'particle', label: '试探粒子及轨迹', defaultVisible: true },
    { id: 'profileCurve', label: '电势剖面（坐标见图）', defaultVisible: true }
  ],
  telemetryChannels:allChannels,
  getTelemetryChannels:p=>{
    const keys=p.mode==='deflection-tube'?['py','vy','ek','tubeWork']:['phi','eMag','ek','totalEnergy'];
    return keys.flatMap(key=>allChannels.filter(c=>c.key===key).map(c=>p.mode==='dipole-point-charges'&&key==='phi'?{...c,label:'归一化电势 φ*',unit:'Φ₀'}:
      p.mode==='dipole-point-charges'&&key==='eMag'?{...c,label:'归一化场强 |E*|',unit:'E₀'}:c));
  },
  getForceVectors: (state, params) => {
    const obs = computeObservables(state, params);
    const fx = params.testChargeRatio * (obs.Ex ?? 0);
    const fy = params.testChargeRatio * (obs.Ey ?? 0);
    return [
      {
        id: 'electric-force',
        label: 'qE (m=1kg)',
        unit:'N',
        origin: { x: state.px, y: state.py },
        force: { x: fx, y: fy },
        category: 'electric',
        color: '#38bdf8'
      }
    ];
  },
  getControlHandles: (state, params) => {
    // Source and initial-condition edits are valid only before the trajectory
    // acquires history. Never teleport a particle or rewrite its field mid-run.
    if(state.t>1e-12)return [];
    const handles:ControlHandle[]=[];
    if(params.mode==='dipole-point-charges'){
      handles.push(
        {
          id:'q1-pos',label:`q₁=${params.q1MicroC}μC`,position:{x:params.x1,y:0},handleKind:'point',
          color:params.q1MicroC>=0?'#f43f5e':'#38bdf8',
          // The source symbol is painted regardless of the optional field layers.
          ...(usesStockChargeCaptions(params)?{showWhenIdle:false}:{}),
          onDrag:wp=>({x1:snapParam(wp.x,-2.2,-.3,.1,1)})
        },
        {
          id:'q2-pos',label:`q₂=${params.q2MicroC}μC`,position:{x:params.x2,y:0},handleKind:'point',
          color:params.q2MicroC>=0?'#f43f5e':'#38bdf8',
          ...(usesStockChargeCaptions(params)?{showWhenIdle:false}:{}),
          onDrag:wp=>({x2:snapParam(wp.x,.3,2.2,.1,1)})
        }
      );
    }
    // The ideal tube's centerline entry is a fixed model boundary; its
    // piecewise no-fringe-field potential is only energy-consistent there.
    if(params.mode==='deflection-tube')return handles;
    const initialX=params.mode==='uniform-three-point'?-1.2:-2.2;
    handles.push({
      id:'initial-particle-y',label:`y₀=${params.startY.toFixed(1)} m`,position:{x:initialX,y:params.startY},
      handleKind:'point',color:'#4ade80',requiredLayer:'particle',showWhenIdle:false,nearestAnchorGroup:'initial-particle',
      onDrag:wp=>({startY:snapParam(wp.y,-1.6,1.6,.1,1)})
    });
    const arrowLength=Math.hypot(params.v0x,params.v0y)*INITIAL_VELOCITY_ARROW_SECONDS;
    // Keep the endpoint separate from the start-position handle. At very low
    // speed the arrow is too short for unambiguous pointer/touch hit testing;
    // the exact v0x/v0y inspector fields remain available in that case.
    if(arrowLength>=.18){
      const origin={x:initialX,y:params.startY};
      const position={x:origin.x+params.v0x*INITIAL_VELOCITY_ARROW_SECONDS,y:origin.y+params.v0y*INITIAL_VELOCITY_ARROW_SECONDS};
      handles.push({
        id:'initial-velocity',label:`v₀=(${params.v0x.toFixed(1)}, ${params.v0y.toFixed(1)}) m/s · 0.18 s scale`,
        position,origin,hitSegment:{from:origin,to:position},handleKind:'vector',color:'#4ade80',nearestAnchorGroup:'initial-particle',
        requiredLayer:'particle',showWhenIdle:false,
        onDrag:wp=>({
          v0x:snapParam((wp.x-origin.x)/INITIAL_VELOCITY_ARROW_SECONDS,-4,5,.2,1),
          v0y:snapParam((wp.y-origin.y)/INITIAL_VELOCITY_ARROW_SECONDS,-3,3,INITIAL_VY_STEP_MPS,1)
        })
      });
    }
    return handles;
  },
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'em-electrostatic-field',
      title: '静电场与等势面偏转',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<ElectrostaticParams>
  },
  exportDiagramIR:(state,params)=>{
    const primitives:DiagramPrimitive[]=[];
    if(params.mode==='dipole-point-charges'){
      for(const [x,q] of [[params.x1,params.q1MicroC],[params.x2,params.q2MicroC]] as const){
        primitives.push({kind:'circle',cx:x,cy:0,r:.10});
        if (!usesStockChargeCaptions(params)) {
          primitives.push({kind:'text',x,y:-.22,text:(q>0?'+':'')+q+' μC',align:'middle'});
        }
      }
      for(const pts of linesFor(params)){
        primitives.push({kind:'polyline',points:pts});
        const k=Math.floor(pts.length/2),a=pts[Math.max(0,k-1)]!,b=pts[k]!;
        primitives.push({kind:'arrow',x1:a.x,y1:a.y,x2:b.x,y2:b.y});
      }
    }else if(params.mode==='uniform-three-point'){
      const sol=solveThreePointUniformField(params);
      primitives.push({kind:'polyline',points:[sol.A,sol.B,sol.C],closed:true});
      for(const [id,p] of [['A',sol.A],['B',sol.B],['C',sol.C]] as const)
        primitives.push({kind:'circle',cx:p.x,cy:p.y,r:.035,fill:true},{kind:'text',x:p.x,y:p.y+.14,text:id+' '+p.phi+' V'});
      if(sol.construction){const {start,end}=sol.construction;primitives.push({kind:'line',x1:start.x,y1:start.y,x2:end.x,y2:end.y,strokeWidth:2});}
      const norm=Math.hypot(sol.Ex,sol.Ey);
      if(norm>0)primitives.push({kind:'arrow',x1:0,y1:0,x2:sol.Ex/norm,y2:sol.Ey/norm,label:'E'});
      else primitives.push({kind:'text',x:0,y:1.5,text:'E = 0 · 全平面等势',align:'middle'});
    }else{
      for(const y of [-1,1])primitives.push({kind:'line',x1:-1,y1:y,x2:1,y2:y,strokeWidth:3});
      primitives.push({kind:'line',x1:-1.6,y1:0,x2:2.6,y2:0,dashed:true},
        {kind:'text',x:0,y:1.25,text:params.uDeflectV>0?'−':params.uDeflectV<0?'+':'0',align:'middle'},
        {kind:'text',x:0,y:-1.25,text:params.uDeflectV>0?'+':params.uDeflectV<0?'−':'0',align:'middle'});
      if(params.uDeflectV!==0)primitives.push({kind:'arrow',x1:0,y1:-.5*Math.sign(params.uDeflectV),x2:0,y2:.5*Math.sign(params.uDeflectV),label:'E'});
    }
    if(params.mode!=='deflection-tube')for(const c of contoursFor(params))for(const seg of c.segments)
      primitives.push({kind:'line',x1:seg.a.x,y1:seg.a.y,x2:seg.b.x,y2:seg.b.y,dashed:true});
    primitives.push({kind:'trajectory',points:state.trail,strokeWidth:2},{kind:'circle',cx:state.px,cy:state.py,r:.05,fill:true});
    const pts=[...state.trail,{x:state.px,y:state.py}];
    const viewBox={minX:Math.min(-3.4,...pts.map(p=>p.x-.2)),minY:Math.min(-2.4,...pts.map(p=>p.y-.2)),maxX:Math.max(3.4,...pts.map(p=>p.x+.2)),maxY:Math.max(2.4,...pts.map(p=>p.y+.2))};
    if (usesStockChargeCaptions(params)) {
      // Put the two values in the worksheet margin directly over their sources.
      // Field, contour and trajectory primitives retain all their original ink.
      const y=viewBox.maxY+(viewBox.maxY-viewBox.minY)*.025;
      primitives.push(
        {kind:'mathLabel',x:params.x1,y,text:'+'+params.q1MicroC+' μC',align:'middle',fontSize:14},
        {kind:'mathLabel',x:params.x2,y,text:(params.q2MicroC>0?'+':'')+params.q2MicroC+' μC',align:'middle',fontSize:14}
      );
    }
    // Keep the signed opposite-charge worksheet and non-stock inputs intact.
    // The eight remaining stock scenes use a single isotropic physical map
    // plus independent state/interpretation rails; never stretch the field.
    const nativeStock=electrostaticPresets.slice(1).some(spec=>
      Object.entries(spec.params).every(([key,value])=>params[key as keyof ElectrostaticParams]===value));
    if(nativeStock){
      const width=960,height=680,items:DiagramPrimitive[]=[];
      const tube=params.mode==='deflection-tube',dipole=params.mode==='dipole-point-charges';
      const box=tube?{minX:Math.min(-1.8,...pts.map(p=>p.x-.2)),maxX:Math.max(2.8,...pts.map(p=>p.x+.2)),
        minY:Math.min(-1.45,...pts.map(p=>p.y-.2)),maxY:Math.max(1.45,...pts.map(p=>p.y+.2))}:viewBox;
      const cx=(box.minX+box.maxX)/2,cy=(box.minY+box.maxY)/2;
      const scale=Math.min(840/(box.maxX-box.minX),348/(box.maxY-box.minY));
      const world=(x:number,y:number)=>({x:cx+(x-480)/scale,y:cy+(315-y)/scale});
      const lo=world(28,652),hi=world(932,28);
      const text=(x:number,y:number,value:string,font=22,align:'start'|'middle'|'end'='middle')=>
        items.push({kind:'text',...world(x,y),text:value,align,svgFontSize:font});
      const num=(v:number,n=3)=>v.toFixed(n);
      const o=computeObservables(state,params);
      const fieldName=dipole?'等量同种点电荷 · 软化归一化场':tube?'带电粒子偏转 · 理想平行板':'匀强电场 · 三点电势构造';
      text(480,48,fieldName,26);
      if(dipole)text(480,84,'q₁=+'+params.q1MicroC+' μC · q₂=+'+params.q2MicroC+' μC · 连线中点 E*=0');
      else if(tube)text(480,84,'U₁='+params.uAccelV+' V · U₂='+params.uDeflectV+' V · q/m='+num(params.testChargeRatio,1)+' C/kg · d=2 m');
      else text(480,84,'φA='+params.phiA+' V · φB='+params.phiB+' V · φC='+params.phiC+' V');
      // Maintain the original physical line, contour, arrow and trajectory
      // coordinates. Text only is moved to dedicated margins when necessary.
      // Contour samples are tiny segments. SVG restarts its dash pattern
      // on each line, making the old contour look solid. Chain only shared
      // endpoints within the same contour level; never bridge disconnected
      // components or alter the sampled geometry.
      if(!tube){
        type P={x:number;y:number};
        const key=(p:P)=>p.x.toFixed(8)+','+p.y.toFixed(8);
        for(const contour of contoursFor(params)){
          const edges=contour.segments,adj=new Map<string,number[]>();
          edges.forEach((edge,i)=>{for(const endpoint of [edge.a,edge.b]){
            const k=key(endpoint);const list=adj.get(k)??[];list.push(i);adj.set(k,list);
          }});
          const seen=new Set<number>();
          const trace=(i:number,start:P)=>{
            const chain:P[]=[start];let current=start,j=i;
            while(!seen.has(j)){
              seen.add(j);const edge=edges[j]!;
              current=key(edge.a)===key(current)?edge.b:edge.a;chain.push(current);
              const links=adj.get(key(current))??[];
              if(links.length!==2)break;
              const next=links.find(k=>!seen.has(k));if(next===undefined)break;j=next;
            }
            items.push({kind:'polyline',points:chain,dashed:true});
          };
          edges.forEach((edge,i)=>{if(seen.has(i))return;
            if(adj.get(key(edge.a))?.length!==2)trace(i,edge.a);
            else if(adj.get(key(edge.b))?.length!==2)trace(i,edge.b);
          });
          edges.forEach((edge,i)=>{if(!seen.has(i))trace(i,edge.a);});
        }
      }
      for(const item of primitives){
        if(item.kind==='mathLabel'||(!tube&&item.kind==='line'&&item.dashed))continue;
        if(item.kind==='text'){
          if(dipole||item.text.startsWith('E = 0'))continue;
          items.push({...item,svgFontSize:18});
        }else items.push(item);
      }
      if(dipole){
        for(const x of [params.x1,params.x2]){
          // Values retain the real source columns above the field ink.
          items.push({kind:'text',x,y:world(480,119).y,text:'+3 μC',align:'middle',svgFontSize:18});
          items.push({kind:'text',x,y:-.035,text:'+',align:'middle',svgFontSize:18});
        }
        items.push({kind:'circle',cx:(params.x1+params.x2)/2,cy:0,r:.045,fill:false});
      }
      text(480,530,dipole?'实线：场线 · 虚线：等势线 · 空心中点：零场强点':tube?'两实线：极板 · 虚线：中轴 · E 箭头：板内场方向':'虚线：等势线 · 实线：三点构造 · E 箭头：场方向',19);
      const a=world(48,545),b=world(912,545);items.push({kind:'line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,strokeWidth:1});
      text(48,575,'t='+num(state.t,5)+' s · x='+num(state.px)+' m · y='+num(state.py)+' m',20,'start');
      text(48,603,'vₓ='+num(state.vx)+' m/s · vᵧ='+num(state.vy)+' m/s',20,'start');
      if(dipole)text(48,631,'φ*='+num(o.phi??0)+' · |E*|='+num(o.eMag??0)+' · η='+num(params.testChargeRatio,1)+'（归一化）',20,'start');
      else if(tube)text(48,631,'板内 Eᵧ='+num(params.uDeflectV/2)+' V/m · W='+num(state.tubeWork)+' J（单位质量模型）',20,'start');
      else {const sol=solveThreePointUniformField(params);text(48,631,'Eₓ='+num(sol.Ex)+' V/m · Eᵧ='+num(sol.Ey)+' V/m'+(!sol.construction?' · 全平面等势':''),20,'start');}
      const phase=state.tubePhase==='hit'?'首次触板 · 停止':state.tubePhase==='exit'?'已出板 · 无边缘场':state.tubePhase==='inside'?'板内偏转':tube?(params.testChargeRatio===0?'中性粒子 · 无加速初速':'入板前 · 加速区已完成'):'实心点：当前试探粒子 · 轨迹为实际积分样本';
      text(480,659,phase,18);
      return {width,height,viewBox:{minX:lo.x,minY:lo.y,maxX:hi.x,maxY:hi.y},title:fieldName,primitives:items};
    }
    return {width:720,height:440,viewBox,title:'静电场与粒子运动',primitives};
  },
  renderCanvas: (ctx, state, params, viewport, activeLayers) => {
    const m = createWorldMapper(viewport);
    const labels: CanvasLabel[] = [];
    const stockCaptions = usesStockChargeCaptions(params);
    const uniformCaptions = params.mode==='uniform-three-point';
    const uniformFont = viewport.height>=1700?Math.max(20,Math.round(13*classroomMarkScale(viewport.width,viewport.height))):13;
    const tubeInkScale = params.mode==='deflection-tube'&&viewport.height>=900?Math.max(1,classroomMarkScale(viewport.width,viewport.height)):1;
    const tubeFont=Math.round(13*tubeInkScale);
    const captionFont = stockCaptions && viewport.height >= 1700
      ? Math.max(20, Math.round(14 * classroomMarkScale(viewport.width, viewport.height)))
      : 12;
    const captionHeight = Math.max(22, captionFont + 4);
    const captionAnchors = stockCaptions
      ? [m.toScreen(params.x1, -.15), m.toScreen(params.x2, -.15)] : [];
    // Host chrome can overlap a full-size backing canvas in workbench mode.
    // Read actual bounds only for this preset; the standalone canvas has no
    // floating chrome. Never use guessed breakpoint panel widths.
    const hostId=ctx.canvas?.dataset?.testid;
    const nativeHost=hostId==='simulation-canvas'||(uniformCaptions&&hostId==='sf-canvas');
    const fieldBoard=uniformCaptions&&nativeHost;
    // The signed pair also has an inset on the teacher canvas. Preserve the
    // old caption route but measure the current host chrome for both insets.
    const measuredHost = (stockCaptions||uniformCaptions) && nativeHost ? (() => {
      const canvas=ctx.canvas,b=canvas.getBoundingClientRect();
      if(!b.width||!b.height)return [];
      return Array.from(canvas.ownerDocument.querySelectorAll('[data-testid="right-control-panel"],[data-testid="floating-scope-dock"],[data-testid="fullscreen-title"],[data-testid="fullscreen-formula"],[data-testid="fullscreen-controls"],[data-testid="story-hud"]'+(uniformCaptions?',button[data-testid^="direct-scalar-"][aria-expanded]':'')))
        .filter(el=>el.getClientRects().length&&canvas.ownerDocument.defaultView?.getComputedStyle(el).visibility!=='hidden').map(el=>{
          const r=el.getBoundingClientRect(),x=viewport.width/b.width,y=viewport.height/b.height;
          return {left:(r.left-b.left)*x-6,right:(r.right-b.left)*x+6,top:(r.top-b.top)*y-6,bottom:(r.bottom-b.top)*y+6};
        }).filter(r=>r.right>0&&r.left<viewport.width&&r.bottom>0&&r.top<viewport.height);
    })() : [];
    const hostRects = isEqualStockPair(params)||uniformCaptions ? measuredHost : [];
    const captionObstacles: LabelObstacle[] | undefined = stockCaptions
      ? [...(viewport.hostLabelObstacles ?? []), ...hostRects.map(r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,width:r.right-r.left,height:r.bottom-r.top}))]  : undefined;
    const uniformObstacles:LabelObstacle[] = uniformCaptions ? [...(viewport.hostLabelObstacles??[]),...hostRects.map(r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,width:r.right-r.left,height:r.bottom-r.top}))] : [];
    const reserveUniformPoint=(x:number,y:number,r:number)=>{if(uniformCaptions)uniformObstacles.push({x,y,width:2*(r+4),height:2*(r+4)});};
    const reserveUniformSegment=(a:{x:number;y:number},b:{x:number;y:number},r:number)=>{
      const n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/6));
      for(let i=0;i<=n;i++)reserveUniformPoint(a.x+(b.x-a.x)*i/n,a.y+(b.y-a.y)*i/n,r);
    };
    if(uniformCaptions&&activeLayers.has('particle')){const p=m.toScreen(state.px,state.py);reserveUniformPoint(p.x,p.y,Math.max(3,m.len(.04)));}
    // Only retain geometry within the label resolver's search radius. These
    // are obstacles for text placement, not changes to the sampled field.
    const captionSearch = 8 * Math.max(captionHeight + 5, 24) + 100;
    // v₀ is anchored at the vector, not at either charge. In particular its
    // label can lie beyond BOTH charge-centred pruning windows on a projector.
    // Keep all actual segments for this one t=0 label only, not during play.
    const velocityInk: LabelObstacle[] | undefined = stockCaptions && state.t<=1e-12 &&
      activeLayers.has('particle') && Math.hypot(params.v0x,params.v0y)*INITIAL_VELOCITY_ARROW_SECONDS>=.18 ? [] : undefined;
    const avoid = (ax:number,ay:number,bx:number,by:number,pad:number) => {
      if (!captionObstacles) return;
      const x=(ax+bx)/2,y=(ay+by)/2,width=Math.abs(bx-ax)+2*pad,height=Math.abs(by-ay)+2*pad;
      if (velocityInk) velocityInk.push({x,y,width,height});
      if (captionAnchors.some(a=>Math.abs(x-a.x)<=captionSearch+width/2 && Math.abs(y-a.y)<=captionSearch+height/2)) {
        captionObstacles.push({x,y,width,height});
      }
    };
    const paper=viewport.theme==='projector';
    const ink=paper?'#0f172a':'#e2e8f0', guide=paper?'#64748b':'#94a3b8';
    const blue=paper?'#0369a1':'#38bdf8', gold=paper?'#92400e':'#fbbf24',green=paper?'#166534':'#4ade80';
    const arrow=(x1:number,y1:number,x2:number,y2:number,color:string,width=2)=>{
      const dx=x2-x1,dy=y2-y1,n=Math.hypot(dx,dy);if(n<1e-9)return;
      const ux=dx/n,uy=dy/n,h=Math.min(9,n*.45);
      ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=width;
      ctx.beginPath();ctx.moveTo(x1,y1);ctx.lineTo(x2,y2);ctx.stroke();
      ctx.beginPath();ctx.moveTo(x2,y2);ctx.lineTo(x2-h*ux+h*.45*uy,y2-h*uy-h*.45*ux);ctx.lineTo(x2-h*ux-h*.45*uy,y2-h*uy+h*.45*ux);ctx.closePath();ctx.fill();
      if (captionObstacles) avoid(x1,y1,x2,y2,2.5+h+width/2);
    };
    ctx.save();

    if (activeLayers.has('equipotentials') && params.mode !== 'deflection-tube') {
      const contours = contoursFor(params);
      ctx.strokeStyle = paper?'rgba(146,64,14,.65)':'rgba(251,191,36,.55)';
      ctx.lineWidth = 1.2;
      // Limit the visual change to the outstanding equal-charge / uniform
      // families. The signed opposite-charge family retains its paint path.
      const continuous = isEqualStockPair(params) || params.mode==='uniform-three-point';
      ctx.setLineDash(continuous ? [5, 4] : [4, 3]);
      for (const c of contours) {
        ctx.beginPath();
        if(continuous){
          for(const chain of liveEquipotentialChains(c.segments)){
            const first=m.toScreen(chain[0]!.x,chain[0]!.y);
            ctx.moveTo(first.x,first.y);
            for(let i=1;i<chain.length;i++){
              const p=chain[i]!,b=m.toScreen(p.x,p.y);ctx.lineTo(b.x,b.y);
            }
          }
          // Retain exactly the previous caption obstacle samples.
          if(captionObstacles)for(const seg of c.segments){
            const a=m.toScreen(seg.a.x,seg.a.y),b=m.toScreen(seg.b.x,seg.b.y);
            avoid(a.x,a.y,b.x,b.y,3.1);
          }
        }else for (const seg of c.segments) {
          const a = m.toScreen(seg.a.x, seg.a.y);
          const b = m.toScreen(seg.b.x, seg.b.y);
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          if (captionObstacles) avoid(a.x,a.y,b.x,b.y,3.1);
        }
        ctx.stroke();
      }
      ctx.setLineDash([]);
    }

    if (activeLayers.has('fieldLines')) {
      if (params.mode === 'dipole-point-charges') {
        const lines = linesFor(params);
        ctx.strokeStyle = paper?'rgba(3,105,161,.78)':'rgba(56,189,248,.65)';
        ctx.lineWidth = 1.5;
        for (const pts of lines) {
          if (pts.length < 2) continue;
          ctx.beginPath();
          let previous = m.toScreen(pts[0]!.x, pts[0]!.y);
          ctx.moveTo(previous.x, previous.y);
          for (let i = 1; i < pts.length; i++) {
            const point = m.toScreen(pts[i]!.x, pts[i]!.y);
            ctx.lineTo(point.x, point.y);
            if (captionObstacles) avoid(previous.x,previous.y,point.x,point.y,3.25);
            previous=point;
          }
          ctx.stroke();
          const k=Math.floor(pts.length/2),at=pts[k]!,field=evalPointChargePotentialAndField(at.x,at.y,params);
          const norm=Math.hypot(field.Ex,field.Ey);
          if(norm>1e-8){const p=m.toScreen(at.x,at.y),q=m.toScreen(at.x+.10*field.Ex/norm,at.y+.10*field.Ey/norm);arrow(p.x,p.y,q.x,q.y,blue,1.5);}
          ctx.strokeStyle=paper?'rgba(3,105,161,.78)':'rgba(56,189,248,.65)';ctx.lineWidth=1.5;
        }
      } else if (params.mode === 'uniform-three-point') {
        const sol = solveThreePointUniformField(params);
        const pts = [
          { ...sol.A, name: `A(${sol.A.phi}V)` },
          { ...sol.B, name: `B(${sol.B.phi}V)` },
          { ...sol.C, name: `C(${sol.C.phi}V)` }
        ];
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 1.5;
        const a = m.toScreen(sol.A.x, sol.A.y);
        const b = m.toScreen(sol.B.x, sol.B.y);
        const c = m.toScreen(sol.C.x, sol.C.y);
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.lineTo(c.x, c.y);
        ctx.closePath();
        ctx.stroke();

        // On both boards a number must stay off the actual triangle,
        // construction and velocity segments, not merely the point marks.
        if(fieldBoard){reserveUniformSegment(a,b,1);reserveUniformSegment(b,c,1);reserveUniformSegment(c,a,1);}
        if(sol.construction){
          const start=m.toScreen(sol.construction.start.x,sol.construction.start.y),end=m.toScreen(sol.construction.end.x,sol.construction.end.y);
          ctx.strokeStyle=gold;ctx.lineWidth=2.5;ctx.beginPath();ctx.moveTo(start.x,start.y);ctx.lineTo(end.x,end.y);ctx.stroke();
          ctx.fillStyle=gold;ctx.beginPath();ctx.arc(end.x,end.y,3,0,Math.PI*2);ctx.fill();
          reserveUniformPoint(end.x,end.y,3);
          if(fieldBoard)reserveUniformSegment(start,end,2);
          if(sol.construction.fraction>0&&sol.construction.fraction<1){
            const {start:vertex}=sol.construction;
            const text='D ('+vertex.phi+'V)',font=uniformFont+'px sans-serif';
            let x=end.x,y=end.y+uniformFont+7;
            if(fieldBoard){
              // D is on the side opposite the equal-voltage vertex. Put
              // its label *outside that side*, away from the construction.
              // A fixed downward offset can put D directly under C instead.
              const edge=pts.filter(p=>p.x!==vertex.x||p.y!==vertex.y).map(p=>m.toScreen(p.x,p.y));
              const u=edge[0],v=edge[1];
              if(edge.length===2&&u&&v){
                const dx=v.y-u.y,dy=u.x-v.x,norm=Math.hypot(dx,dy);
                if(norm>0){
                  const dir=Math.sign(dx*(end.x-start.x)+dy*(end.y-start.y));
                  const nx=dir*dx/norm,ny=dir*dy/norm;
                  ctx.save();ctx.font=font;
                  const gap=8+Math.abs(nx)*(ctx.measureText(text).width+12)/2+Math.abs(ny)*(uniformFont+6)/2;
                  ctx.restore();
                  x=end.x+gap*nx;y=end.y+gap*ny;
                }
              }
            }
            labels.push({id:'equal-constructed',x,y,text,color:gold,font,height:uniformFont+6});
          }
        }
        const eMag=Math.hypot(sol.Ex,sol.Ey);
        if(eMag>0){
          const a=m.toScreen(0,0),b=m.toScreen(1.1*sol.Ex/eMag,1.1*sol.Ey/eMag);
          arrow(a.x,a.y,b.x,b.y,blue,3);
          reserveUniformSegment(a,b,3);reserveUniformPoint(b.x,b.y,8);
          labels.push({id:'uniform-field-vector',x:b.x,y:b.y+(b.y>=a.y?1:-1)*(uniformFont+9),text:'E = '+eMag.toFixed(2)+' V/m',color:blue,font:uniformFont+'px sans-serif',height:uniformFont+6});
        }else{
          const a=m.toScreen(0,1.5);labels.push({id:'zero-uniform',x:a.x,y:a.y,text:'E = 0 · 全平面等势',color:gold,font:'bold '+(uniformFont+1)+'px sans-serif',height:uniformFont+7});
        }
        for (const pt of pts) {
          const point = m.toScreen(pt.x, pt.y);
          ctx.fillStyle=ink;
          ctx.beginPath();
          ctx.arc(point.x, point.y, Math.max(3,m.len(0.025)), 0, Math.PI * 2);
          ctx.fill();
          reserveUniformPoint(point.x,point.y,Math.max(3,m.len(.025)));
          // When A is the equal-voltage vertex, D and C share side BC.
          // C is the lower endpoint: use its lower half-plane, rather
          // than letting its readout jump up beside D on a compact board.
          const origin=sol.construction?.start;
          const below=fieldBoard&&pt.x===sol.C.x&&pt.y===sol.C.y&&origin?.x===sol.A.x&&origin.y===sol.A.y;
          const y=below?point.y+Math.max(m.len(.1),uniformFont+14):point.y-Math.max(m.len(.1),uniformFont+6);
          labels.push({ id: `uniform-point-${pt.name[0]}`, x: point.x, y, text: pt.name, color: ink, font: uniformFont+'px sans-serif',height:uniformFont+6 });
        }
      } else {
        // Parallel plates
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        const plateLeftTop = m.toScreen(-1.0, 1.0);
        const plateRightTop = m.toScreen(1.0, 1.0);
        const plateLeftBottom = m.toScreen(-1.0, -1.0);
        const plateRightBottom = m.toScreen(1.0, -1.0);
        ctx.beginPath();
        ctx.moveTo(plateLeftTop.x, plateLeftTop.y);
        ctx.lineTo(plateRightTop.x, plateRightTop.y);
        ctx.moveTo(plateLeftBottom.x, plateLeftBottom.y);
        ctx.lineTo(plateRightBottom.x, plateRightBottom.y);
        ctx.stroke();
        const sign=Math.sign(params.uDeflectV);
        const left=m.toScreen(-1,1),right=m.toScreen(1,-1);
        if(sign){
          ctx.fillStyle=paper?'rgba(3,105,161,.07)':'rgba(56,189,248,.09)';ctx.fillRect(left.x,left.y,right.x-left.x,right.y-left.y);
          for(let i=0;i<5;i++){
            const x=-.8+i*.4,a=m.toScreen(x,-.60*sign),b=m.toScreen(x,.60*sign);
            arrow(a.x,a.y,b.x,b.y,blue,1.4*tubeInkScale);
          }
        }
        for(const y of [-1,1]){
          const a=m.toScreen(-1,y),b=m.toScreen(1,y),c=y===sign?blue:y===-sign?gold:guide;
          ctx.strokeStyle=c;ctx.lineWidth=5*tubeInkScale;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
          const mid=m.toScreen(0,y);labels.push({id:'plate-'+y,x:mid.x,y:mid.y+(y>0?-1:1)*(tubeFont+5),text:sign===0?'0 V':y===sign?'− 极板':'+ 极板',color:c,font:'bold '+tubeFont+'px sans-serif',height:tubeFont+4});
        }
        const axisA=m.toScreen(-1.6,0),axisB=m.toScreen(2.7,0);
        ctx.strokeStyle=guide;ctx.lineWidth=1;ctx.setLineDash([5,5]);ctx.beginPath();ctx.moveTo(axisA.x,axisA.y);ctx.lineTo(axisB.x,axisB.y);ctx.stroke();ctx.setLineDash([]);
      }
    }

    if (params.mode === 'dipole-point-charges') {
      const drawCharge = (x: number, q: number, label: string) => {
        const color=q>0?(paper?'#be123c':'#fb7185'):q<0?blue:guide;
        ctx.fillStyle=color;
        const point = m.toScreen(x, 0);
        ctx.beginPath();
        const r=Math.max(5,m.len(.095));
        ctx.save();if(!paper&&q!==0){ctx.shadowColor=color;ctx.shadowBlur=14;}
        ctx.arc(point.x, point.y,r,0,Math.PI*2);ctx.fill();ctx.restore();
        ctx.fillStyle=paper?'#fff':'#0f172a';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=`bold ${isEqualStockPair(params)&&viewport.height>=1700?Math.max(20,Math.round(13*classroomMarkScale(viewport.width,viewport.height))):13}px sans-serif`;ctx.fillText(q>0?'+':q<0?'−':'0',point.x,point.y);ctx.textBaseline='alphabetic';
        if (captionObstacles) avoid(point.x-r,point.y-r,point.x+r,point.y+r,3);
        labels.push({ id: `charge-${label}`, x: point.x, y: point.y + m.len(0.15), text: `${label}${q > 0 ? '+' : ''}${q} μC`, color: ink, font: `bold ${captionFont}px sans-serif`, ...(stockCaptions ? {height:captionHeight} : {}) });
      };
      drawCharge(params.x1, params.q1MicroC, 'q₁=');
      drawCharge(params.x2, params.q2MicroC, 'q₂=');
    }

    if (activeLayers.has('particle')) {
      if(state.t<=1e-12&&params.mode!=='deflection-tube'&&Math.hypot(params.v0x,params.v0y)*INITIAL_VELOCITY_ARROW_SECONDS>=.18){
        const x0=params.mode==='uniform-three-point'?-1.2:-2.2,y0=params.startY;
        const tipX=x0+params.v0x*INITIAL_VELOCITY_ARROW_SECONDS,tipY=y0+params.v0y*INITIAL_VELOCITY_ARROW_SECONDS;
        const a=m.toScreen(x0,y0),b=m.toScreen(tipX,tipY),angle=Math.atan2(b.y-a.y,b.x-a.x),head=8;
        ctx.strokeStyle=green;ctx.fillStyle=green;ctx.lineWidth=2.2;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();
        ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-head*Math.cos(angle-Math.PI/6),b.y-head*Math.sin(angle-Math.PI/6));
        ctx.lineTo(b.x-head*Math.cos(angle+Math.PI/6),b.y-head*Math.sin(angle+Math.PI/6));ctx.closePath();ctx.fill();
        if(fieldBoard){reserveUniformSegment(a,b,2);reserveUniformPoint(b.x,b.y,8);}
        labels.push({id:'initial-v0',x:b.x+7,y:b.y-5,text:'v₀ (0.18 s scale)',color:green,font:'12px sans-serif'});
      }
      if (state.trail.length > 1) {
        ctx.strokeStyle = green;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        const first = m.toScreen(state.trail[0]!.x, state.trail[0]!.y);
        ctx.moveTo(first.x, first.y);
        let prior=first;
        for (let i = 1; i < state.trail.length; i++) {
          const point = m.toScreen(state.trail[i]!.x, state.trail[i]!.y);
          ctx.lineTo(point.x, point.y);
          if(fieldBoard&&Math.max(point.x,prior.x)>=0&&Math.min(point.x,prior.x)<=viewport.width&&
             Math.max(point.y,prior.y)>=0&&Math.min(point.y,prior.y)<=viewport.height){
            if(Math.hypot(point.x-prior.x,point.y-prior.y)<5)reserveUniformPoint(point.x,point.y,2);
            else reserveUniformSegment(prior,point,2);
          }
          prior=point;
        }
        ctx.stroke();
      }
      const particle = m.toScreen(state.px, state.py);
      ctx.fillStyle = green;
      ctx.beginPath();
      ctx.arc(particle.x, particle.y, Math.max(3,m.len(0.04)), 0, Math.PI * 2);
      ctx.fill();
    }

    if (activeLayers.has('profileCurve') && params.mode === 'dipole-point-charges') {
      // World-anchored inset respects pan/zoom; plot an honest range, not a clipped curve.
      // Only the isolated E01 host supplies a measured independent graph
      // rail. Keep Web's world-anchored legacy inset and its manual camera.
      const offlineRail=(viewport as Viewport & {electroProfileRail?:{x:number;y:number;scale:number}}).electroProfileRail;
      const a=m.toScreen(-3.1,2.15),u=offlineRail?.scale??m.len(1.8)/200;
      // The standalone host can put the world-anchored top slightly outside
      // the backing Canvas. Move only that inset, not its scale or samples.
      const halfBorder = u / 2;
      const profile=pointChargePotentialProfile(params);
      const profileTop = (stockCaptions||profile.axis==='y') && a.y < halfBorder ? 6 + halfBorder : a.y;
      // Keep the optional trial marker visible next to the stock scene's
      // inset in the one compact generated lesson. Use the initial trial
      // coordinate for a stable rail; don't move the plot while it plays.
      const home=m.toScreen(-2.2,params.startY),margin=16;
      const compactStory=isOppositeStockPair(params)&&viewport.width<=1060&&activeLayers.has('particle')&&
        ctx.canvas?.dataset?.testid==='simulation-canvas'&&
        !!ctx.canvas.ownerDocument?.querySelector('[data-testid="story-hud"]');
      const crossing=home.x>=a.x-5&&home.x<=a.x+200*u+5&&home.y>=profileTop-5&&home.y<=profileTop+114*u+5;
      const rightInsetX=viewport.width-200*u-margin;
      let profileLeft=compactStory&&crossing&&rightInsetX>home.x+20?rightInsetX:a.x;
      let placedTop=profileTop;
      // Anchor the profile independently from the editable η control.
      // In both teaching layouts the direct-control host can choose any of
      // the 114 × 30 px lanes at (home.x+12 | home.x−126, home.y−62…+32).
      // Account for all of them and 5 px clearance even once play has hidden
      // η, so the curve cannot jump at the first frame or on a paused edit.
      const etaLane=hostId==='simulation-canvas'&&stockCaptions&&activeLayers.has('particle');
      if (!offlineRail && (isEqualStockPair(params)||etaLane)) {
        const route=activeLayers.has('particle')?equalTeachingPath(params).map(p=>m.toScreen(p.x,p.y)):[];
        // Reserve a stable inset rail using initial geometry, not the moving
        // particle. Keep it inside the backing Canvas in every host.
        const w=200*u,h=114*u,pad=Math.max(5,m.len(.04))+6;
        const left=Math.max(margin,Math.min(a.x,viewport.width-w-margin));
        const top=Math.max(6+halfBorder,Math.min(profileTop,viewport.height-h-margin));
        const bottom=viewport.height-h-margin;
        const safe=(x:number,y:number)=>{
          if(x<halfBorder||y<halfBorder||x+w>viewport.width-halfBorder||y+h>viewport.height-halfBorder)return false;
          const blocked=(cx:number,cy:number,r:number)=>cx+r>=x&&cx-r<=x+w&&cy+r>=y&&cy-r<=y+h;
          if(activeLayers.has('particle')&&blocked(home.x,home.y,pad))return false;
          if(route.some(c=>blocked(c.x,c.y,pad)))return false;
          if(etaLane && x<home.x+131&&x+w>home.x-131&&y<home.y+67&&y+h>home.y-67)return false;
          if(measuredHost.some(r=>x<r.right&&x+w>r.left&&y<r.bottom&&y+h>r.top))return false;
          return [params.x1,params.x2].every(q=>{
            const c=m.toScreen(q,0);
            return !blocked(c.x,c.y,Math.max(5,m.len(.095))+8);
          });
        };
        const candidates=[[left,top],[rightInsetX,top],...measuredHost.map(r=>[r.left-w-margin,top]),[viewport.width/2-w/2,top],[left,bottom],[rightInsetX,bottom],...measuredHost.map(r=>[r.left-w-margin,bottom])];
        const candidate=candidates.find(([x,y])=>safe(x!,y!));
        if(candidate){profileLeft=candidate[0]!;placedTop=candidate[1]!;}
      }
      if(offlineRail){profileLeft=offlineRail.x;placedTop=offlineRail.y;}
      if (captionObstacles) avoid(profileLeft,placedTop,profileLeft+200*u,placedTop+114*u,3);
      ctx.save();ctx.translate(profileLeft,placedTop);ctx.scale(u,u);
      const samples=profile.samples;
      const max=Math.max(1,...samples.map(Math.abs));
      ctx.fillStyle=paper?'rgba(248,250,252,.96)':'rgba(15,23,42,.90)';ctx.strokeStyle=guide;ctx.lineWidth=1;
      ctx.beginPath();ctx.roundRect(0,0,200,114,8);ctx.fill();ctx.stroke();
      ctx.fillStyle=ink;ctx.font='12px sans-serif';ctx.textAlign='left';ctx.fillText(profile.title,10,16);
      ctx.font='10px sans-serif';ctx.fillText(max.toFixed(2),6,32);ctx.fillText('−'+max.toFixed(2),6,94);
      ctx.strokeStyle=guide;ctx.beginPath();ctx.moveTo(32,27);ctx.lineTo(32,94);ctx.moveTo(32,60);ctx.lineTo(190,60);ctx.stroke();
      ctx.strokeStyle=gold;ctx.lineWidth=1.6;ctx.beginPath();
      samples.forEach((v,i)=>{const x=32+i*158/100,y=60-v/max*32;if(i===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);});ctx.stroke();
      ctx.fillStyle=ink;ctx.fillText('−2.8',31,106);ctx.textAlign='right';ctx.fillText('2.8 '+profile.axis+'/m',190,106);ctx.restore();
    }

    // Scan available horizontal intervals, nearest to the arrow first. A
    // discrete set of eight rays may miss an entire gap between two curves.
    // Do not erase a field line, clip a contour or move any physical marker.
    const drawScale=(tag:CanvasLabel, fixed:readonly LabelObstacle[])=>{
      if(!velocityInk)return false;
      const origin=m.toScreen(-2.2,params.startY);
      const tip=m.toScreen(-2.2+params.v0x*INITIAL_VELOCITY_ARROW_SECONDS,
        params.startY+params.v0y*INITIAL_VELOCITY_ARROW_SECONDS);
      const spans:LabelObstacle[]=[...velocityInk,...fixed,
        ...measuredHost.map(r=>({x:(r.left+r.right)/2,y:(r.top+r.bottom)/2,width:r.right-r.left,height:r.bottom-r.top})),
        {x:origin.x,y:origin.y,width:hostId?264:28,height:hostId?134:28},
        {x:(origin.x+tip.x)/2,y:(origin.y+tip.y)/2,width:Math.abs(origin.x-tip.x)+20,height:Math.abs(origin.y-tip.y)+20}];
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.font=captionFont+'px sans-serif';ctx.fillStyle=tag.color;
      const rx=ctx.measureText(tag.text).width/2+4,ry=captionFont*.65+4;
      const x0=rx+8,x1=viewport.width-x0,y0=ry+8,y1=viewport.height-y0;
      const bx=Math.max(x0,Math.min(x1,tag.x)),by=Math.max(y0,Math.min(y1,tag.y));
      let score=Infinity,tx=0,ty=0;
      for(let dy=0;dy<=y1-y0&&dy<=score;dy+=Math.max(3,captionFont/4)){
        for(const y of dy===0?[by]:[by-dy,by+dy]){
          if(y<y0||y>y1)continue;
          const lanes=spans.filter(o=>Math.abs(y-o.y)<=ry+o.height/2)
            .map(o=>[o.x-o.width/2-rx,o.x+o.width/2+rx] as const).sort((a,b)=>a[0]-b[0]);
          let lo=x0;
          const consider=(hi:number)=>{
            if(lo>hi)return;
            const x=Math.max(lo,Math.min(bx,hi)),d=Math.hypot(x-bx,y-by);
            if(d<score){score=d;tx=x;ty=y;}
          };
          for(const [left,right] of lanes){
            if(left>x1)break;
            consider(left);lo=Math.max(lo,right);
            if(lo>x1)break;
          }
          consider(x1);
        }
      }
      if(Number.isFinite(score))ctx.fillText(tag.text,tx,ty);
      ctx.restore();
      return Number.isFinite(score);
    };
    if (isEqualStockPair(params) && captionObstacles) {
      // In a dense radial field the generic eight-ray grid may skip the
      // nearby empty sectors. Search fine concentric rings about the actual
      // source, keeping each label on its own source's side of the midplane.
      // No line or contour is erased to make room for text.
      const points=[m.toScreen(params.x1,0),m.toScreen(params.x2,0)];
      const separation=Math.abs(points[1]!.x-points[0]!.x);
      const home=m.toScreen(-2.2,params.startY);
      const fixed=[...captionObstacles];
      if(activeLayers.has('particle')){
        const pad=Math.max(3,m.len(.04))+4;
        fixed.push({x:home.x,y:home.y,width:pad*2,height:pad*2});
        const route=equalTeachingPath(params).map(p=>m.toScreen(p.x,p.y));
        for(let i=1;i<route.length;i++){
          const a=route[i-1]!,b=route[i]!;
          fixed.push({x:(a.x+b.x)/2,y:(a.y+b.y)/2,width:Math.abs(a.x-b.x)+2*pad,height:Math.abs(a.y-b.y)+2*pad});
        }
      }
      const sourceCaptions=labels.filter(label=>label.id.startsWith('charge-'));
      ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
      for(const [i,label] of sourceCaptions.entries()){
        ctx.font=label.font??'bold 12px sans-serif';
        const source=points[i],other=points[1-i];
        if(!source||!other)continue;
        const w=ctx.measureText(label.text).width+8,h=Math.max(15,captionFont+5);
        const limit=Math.min(210*classroomMarkScale(viewport.width,viewport.height),separation*.85);
        const step=Math.max(8,captionFont*.65);
        let found:LabelObstacle|undefined;
        for(let radius=Math.max(16,Math.max(5,m.len(.095))+h/2+4);radius<=limit&&!found;radius+=step){
          // Prefer the lower/outward sector at equal distance; retain the
          // source identity even when positions are dragged.
          for(let k=0;k<24;k++){
            const angle=Math.PI/2+(i===0?1:-1)*k*Math.PI/12;
            const x=source.x+radius*Math.cos(angle),y=source.y+radius*Math.sin(angle);
            if(x-w/2<8||x+w/2>viewport.width-8||y-h/2<8||y+h/2>viewport.height-8)continue;
            if(Math.abs(x-other.x)<Math.abs(x-source.x))continue;
            if(fixed.some(o=>Math.abs(x-o.x)*2<w+o.width&&Math.abs(y-o.y)*2<h+o.height))continue;
            found={x,y,width:w,height:h};break;
          }
        }
        if(!found)found=resolveLabelBoxes([label],(text,font)=>{ctx.font=font??'bold 12px sans-serif';return ctx.measureText(text).width},viewport.width,viewport.height,fixed)[0];
        if(found){
          fixed.push(found);ctx.font=label.font??'bold 12px sans-serif';ctx.fillStyle=label.color;ctx.fillText(label.text,found.x,found.y);
          // Compact field sectors may have no room for the full numeric
          // caption. In that case place an explicit short source ID near its
          // own circle and keep the complete numeric caption in the clear.
          if(Math.hypot(found.x-source.x,found.y-source.y)>.65*separation){
            const tag=i===0?'q₁':'q₂',tw=ctx.measureText(tag).width+6,th=h;
            let short:LabelObstacle|undefined;
            for(let radius=Math.max(16,Math.max(5,m.len(.095))+th/2+3);radius<=separation*.55&&!short;radius+=Math.max(5,captionFont*.4)){
              for(let k=0;k<32;k++){
                const angle=Math.PI/2+(i===0?1:-1)*k*Math.PI/16,x=source.x+radius*Math.cos(angle),y=source.y+radius*Math.sin(angle);
                if(x-tw/2<8||x+tw/2>viewport.width-8||y-th/2<8||y+th/2>viewport.height-8||Math.abs(x-other.x)<Math.abs(x-source.x))continue;
                if(fixed.some(o=>Math.abs(x-o.x)*2<tw+o.width&&Math.abs(y-o.y)*2<th+o.height))continue;
                short={x,y,width:tw,height:th};break;
              }
            }
            if(short){fixed.push(short);ctx.fillText(tag,short.x,short.y);}
          }
        }
      }
      ctx.restore();
      // Source slots only index the two physical charges. The independent v₀
      // scale must still be painted when its initial vector is shown.
      const otherCaptions=labels.filter(label=>!label.id.startsWith('charge-'));
      if(otherCaptions.some(label=>label.id==='initial-v0')){
        const start=m.toScreen(state.px,state.py);
        const tip=m.toScreen(state.px+params.v0x*INITIAL_VELOCITY_ARROW_SECONDS,
          state.py+params.v0y*INITIAL_VELOCITY_ARROW_SECONDS);
        fixed.push({x:(start.x+tip.x)/2,y:(start.y+tip.y)/2,
          width:Math.abs(tip.x-start.x)+16,height:Math.abs(tip.y-start.y)+16});
      }
      const remaining=otherCaptions.filter(t=>t.id!=='initial-v0'||!drawScale(t,fixed));
      resolveAndDrawLabels(ctx,remaining,viewport.width,viewport.height,fixed);
    } else if (velocityInk && captionObstacles) {
      const sources=labels.filter(t=>t.id!=='initial-v0');
      const tag=labels.find(t=>t.id==='initial-v0');
      const reserved=resolveLabelBoxes(sources,(s,f)=>{ctx.font=f??'bold 12px sans-serif';return ctx.measureText(s).width;},
        viewport.width,viewport.height,captionObstacles);
      resolveAndDrawLabels(ctx,sources,viewport.width,viewport.height,captionObstacles);
      if(tag&&!drawScale(tag,[...captionObstacles,...reserved]))
        resolveAndDrawLabels(ctx,[tag],viewport.width,viewport.height,[...captionObstacles,...reserved]);
    } else if (!(uniformCaptions && state.t<=1e-12 && activeLayers.has('particle') &&
      drawCompactUniformFieldReadout(ctx,labels,viewport,uniformObstacles))) {
      // A contour follows the voltage of its marked vertex; at classroom
      // scale several level spacings are shorter than one complete label.
      // Keep that label at its owner and interrupt the dashed backdrop only
      // underneath its typeset plate. Structural strokes are reserved above.
      const legend=fieldBoard&&activeLayers.has('equipotentials')&&
        (params.phiA!==params.phiB||params.phiB!==params.phiC)
        ? labels.map(t=>({...t,bgColor:paper?'#ffffff':'#0c1728'})):labels;
      resolveAndDrawLabels(ctx, legend, viewport.width, viewport.height, uniformCaptions?uniformObstacles:captionObstacles);
    }
    ctx.restore();
  },
  formatFormulas:(state,params)=>{
    const o=computeObservables(state,params);
    if(params.mode==='deflection-tube')return [
      {id:'tube-speed',label:'加速区出口速度（已完成加速）',latex:'v_x=\\sqrt{2|q/m|U_1}',substitutedLatex:'v_x='+state.vx.toFixed(3)+'\\,\\mathrm{m/s}'},
      {id:'tube-motion',label:'理想偏转区（未触板、非零荷质比）',latex:'y_{\\rm exit}=\\operatorname{sgn}(q/m)\\frac{U_2 L_p^2}{4dU_1}',substitutedLatex:state.tubePhase==='hit'?'\\text{plate contact: no exit}':o.yExit===undefined?'y='+state.py.toFixed(3)+'\\,\\mathrm m':'y_{\\rm exit}='+o.yExit.toFixed(3)+'\\,\\mathrm m'},
      {id:'tube-energy',label:'板内电场功—动能',latex:'K-K_0=W_E',substitutedLatex:'K='+o.ek!.toFixed(3)+',\\quad W_E='+state.tubeWork.toFixed(3)+'\\,\\mathrm J'}
    ];
    const normalized=params.mode==='dipole-point-charges';
    return [
      {id:'electrostatic-state',label:normalized?'归一化场强与电势（δ=0.01m）':'匀强场电势梯度',
        latex:normalized?'\\begin{gathered}\\varphi^*=\\sum_i\\frac{q_i^*}{\\sqrt{r_i^2+\\delta^2}}\\\\\\mathbf E^*=-\\nabla\\varphi^*\\end{gathered}':'\\mathbf E=-\\nabla\\varphi',
        substitutedLatex:(normalized?'\\varphi^*=':'\\varphi=')+o.phi!.toFixed(3)+(normalized?'':'\\,\\mathrm V')+',\\quad '+(normalized?'|E^*|=':'|E|=')+o.eMag!.toFixed(3)+(normalized?'':'\\,\\mathrm{V/m}')},
      {id:'electrostatic-energy',label:'单位质量试探粒子能量守恒',
        latex:normalized?'K+\\eta\\varphi^*=\\mathrm{const}':'K+q\\varphi=\\mathrm{const}',substitutedLatex:'E_{\\rm tot}='+o.totalEnergy!.toFixed(4)+'\\,\\mathrm J'}
    ];
  }
}), {
  liveFormulas,
  getDirectScalarGroups:(params:ElectrostaticParams):readonly {
    readonly id:string;readonly label:string;readonly keys:readonly string[];
    readonly position:{readonly x:number;readonly y:number};readonly requiredLayer:string;
  }[]=>{
    const initialParticle=params.mode==='deflection-tube'?{x:-1.4,y:0}:
      params.mode==='uniform-three-point'?{x:-1.2,y:params.startY}:{x:-2.2,y:params.startY};
    const groups:{
      readonly id:string;readonly label:string;readonly keys:readonly string[];
      readonly position:{readonly x:number;readonly y:number};readonly requiredLayer:string;
    }[]=[];
    if(params.mode==='deflection-tube'){
      groups.push({id:'tube-entry-inputs',label:'入射参数',keys:['testChargeRatio','uAccelV'],
        position:initialParticle,requiredLayer:'particle'});
      groups.push({id:'tube-deflection-voltage',label:'U₂',keys:['uDeflectV'],
        position:{x:0,y:1},requiredLayer:'fieldLines'});
    }else{
      groups.push({id:'test-charge-ratio',label:params.mode==='dipole-point-charges'?'η':'q/m',
        keys:['testChargeRatio'],position:initialParticle,requiredLayer:'particle'});
    }
    if(params.mode==='uniform-three-point'){
      groups.push(
        {id:'uniform-potential-a',label:'φA',keys:['phiA'],position:{x:-1.4,y:-.9},requiredLayer:'fieldLines'},
        {id:'uniform-potential-b',label:'φB',keys:['phiB'],position:{x:.2,y:1.1},requiredLayer:'fieldLines'},
        {id:'uniform-potential-c',label:'φC',keys:['phiC'],position:{x:1.5,y:-.7},requiredLayer:'fieldLines'}
      );
    }
    return groups;
  }
});

export default emElectrostaticFieldPlugin;
