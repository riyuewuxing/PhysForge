import { magnetic3dStoryDecks } from './storyDecks.js';
import { createWorldMapper, defineSimulationPlugin, resolveAndDrawLabels, type CanvasLabel, type DiagramPrimitive, type LiveFormulaSpec, type ParamFieldSpec, type TelemetryChannelSpec } from '@physforge/sim-sdk';
import { magnetic3dPresets } from './presets.js';
import {
  buildMagneticConductorPaths,
  checkInvariants,
  computeObservables,
  createInitialState,
  stepMagnetic3d,
  getMagneticDisplayFieldLines,
  type Magnetic3dParams,
  type Magnetic3dState
} from './engine.js';

/** Proper rotation (determinant +1) preserving v × B and the existing side-view projection. */
export function magnetic3dDisplayPoint(p: { x: number; y: number; z: number }) {
  return { x: p.z, y: p.y, z: -p.x };
}

/** Default camera height fits the actual conductor dimensions, not particle state.
 * Geometry changes can refit, but particle steps and ordinary orbit never do. */
export function magnetic3dDefaultVisibleHeight(params: Magnetic3dParams, aspect: number): number {
  const R = Math.max(0.2, params.radiusR);
  const a = Math.max(0.6, Math.min(2.4, aspect));
  switch (params.geometryType) {
    case 'finite-solenoid': return Math.max(5 * R, 3.6 * R / (0.72 * a));
    case 'straight-wire':
    case 'parallel-wires': return Math.max(4.5, 8.8 / (0.78 * a));
    case 'single-loop':
    case 'helmholtz-coil': return Math.max(4.8 * R, 3.2 * R / (0.72 * a));
    case 'uniform-helix': return Math.max(4.8, 4.5 / a);
  }
}

const INITIAL_PARTICLE_STEP = 0.1;

const paramSchema: readonly ParamFieldSpec<Magnetic3dParams>[] = [
  {
    key: 'geometryType',
    kind: 'select',
    label: '3D 载流构型',
    defaultValue: 'helmholtz-coil',
    options: [
      { value: 'helmholtz-coil', label: '亥姆霍兹双线圈' },
      { value: 'single-loop', label: '单匝环形电流' },
      { value: 'finite-solenoid', label: '有限长通电螺线管' },
      { value: 'straight-wire', label: '有限直导线右手螺旋' },
      { value: 'parallel-wires', label: '平行同向双导线' },
      { value: 'uniform-helix', label: '3D 匀强场等距螺旋线' }
    ]
  },
  { key: 'currentI', kind: 'number', label: '线圈/导线电流 I', unit: 'A', min: -5, max: 5, step: 0.5, defaultValue: 2.0 },
  { key: 'radiusR', kind: 'number', label: '线圈半径 R', unit: 'm', min: 0.4, max: 1.6, step: 0.1, defaultValue: 1.0 },
  { key: 'solenoidTurns', kind: 'number', label: '螺线管匝数 N', unit: '匝', min: 4, max: 16, step: 2, defaultValue: 10 },
  { key: 'qOverM', kind: 'number', label: '有向荷质比参数', unit: 'C/kg', min: -4, max: 4, step: INITIAL_PARTICLE_STEP, defaultValue: 1.5 },
  { key: 'vPerp', kind: 'number', label: '垂直初速度 v⊥', unit: 'm/s', min: 0, max: 3, step: INITIAL_PARTICLE_STEP, defaultValue: 1.2 },
  { key: 'vParallel', kind: 'number', label: '轴向初速度 v∥', unit: 'm/s', min: -2, max: 2, step: INITIAL_PARTICLE_STEP, defaultValue: 0.7 },
  { key: 'uniformBz', kind: 'number', label: '匀强模式磁感应强度 Bz', unit: 'T', min: -4, max: 4, step: 0.5, defaultValue: 2.0 }
];

const liveFormulas: readonly LiveFormulaSpec[] = [
  {
    "id": "biot-savart-current",
    "title": "稳恒电流元的毕奥—萨伐尔定律",
    "latex": "d\\mathbf B=\\frac{\\mu_0 \\htmlClass{pf-live-var}{\\htmlData{param=currentI}{I}}}{4\\pi}\\frac{d\\boldsymbol\\ell\\times\\mathbf r}{r^3}",
    "bindings": [
      {
        "tokenKey": "currentI",
        "paramKey": "currentI",
        "label": "线圈/导线电流 I",
        "unit": "A",
        "min": -5,
        "max": 5,
        "step": 0.5,
        "precision": 1
      }
    ],
    "when": {
      "geometryType": [
        "helmholtz-coil",
        "single-loop",
        "finite-solenoid",
        "straight-wire",
        "parallel-wires"
      ]
    }
  },
  {
    "id": "uniform-gyro-frequency",
    "title": "匀强场初始回旋角频率与垂直加速度",
    "latex": "\\begin{aligned}\\omega_c&=\\htmlClass{pf-live-var}{\\htmlData{param=qOverM}{\\left|q/m\\right|}}\\htmlClass{pf-live-var}{\\htmlData{param=uniformBz}{|B_z|}}\\\\a_{\\perp,0}&=\\omega_c \\htmlClass{pf-live-var}{\\htmlData{param=vPerp}{v_\\perp}}\\end{aligned}",
    "bindings": [
      {
        "tokenKey": "qOverM",
        "paramKey": "qOverM",
        "label": "有向荷质比 q/m",
        "unit": "C/kg",
        "min": -4,
        "max": 4,
        "step": INITIAL_PARTICLE_STEP,
        "precision": 1
      },
      {
        "tokenKey": "uniformBz",
        "paramKey": "uniformBz",
        "label": "匀强模式磁感应强度 Bz",
        "unit": "T",
        "min": -4,
        "max": 4,
        "step": 0.5,
        "precision": 1
      },
      {
        "tokenKey": "vPerp",
        "paramKey": "vPerp",
        "label": "垂直初速度 v⊥",
        "unit": "m/s",
        "min": 0,
        "max": 3,
        "step": INITIAL_PARTICLE_STEP,
        "precision": 1
      }
    ],
    "when": {
      "geometryType": [
        "uniform-helix"
      ]
    }
  },
  {
    "id": "uniform-parallel-velocity",
    "title": "匀强磁场沿磁场方向匀速运动",
    "latex": "z=z_0+\\htmlClass{pf-live-var}{\\htmlData{param=vParallel}{v_\\parallel}}t",
    "bindings": [
      {
        "tokenKey": "vParallel",
        "paramKey": "vParallel",
        "label": "轴向初速度 v∥",
        "unit": "m/s",
        "min": -2,
        "max": 2,
        "step": INITIAL_PARTICLE_STEP,
        "precision": 1
      }
    ],
    "when": {
      "geometryType": [
        "uniform-helix"
      ]
    }
  }
];


type Tone='wire'|'field'|'trail'|'velocity'|'force'|'muted'|'ink';
type Mark={primitive:DiagramPrimitive;tone:Tone;solid?:boolean};
type Point={x:number;y:number};
const side=(p:{x:number;y:number;z:number}):Point=>({x:p.z,y:p.y});
/** All primary geometry stays in the exact 3D morph plane z-y.
 * Axial wires overlap in that projection, so show a separately labeled
 * transverse x-y section rather than moving the actual conductor. */
export function magneticProjectionScene(s:Magnetic3dState,p:Magnetic3dParams,layers:ReadonlySet<string>,inset?:Point&{ratio:number;gap:number}):Mark[]{
  const marks:Mark[]=[],R=Math.max(.2,p.radiusR),wire=p.geometryType==='straight-wire'||p.geometryType==='parallel-wires';
  const add=(primitive:DiagramPrimitive,tone:Tone,solid=false)=>marks.push({primitive,tone,solid});
  const line=(a:Point,b:Point,tone:Tone,dashed=false)=>add({kind:'line',x1:a.x,y1:a.y,x2:b.x,y2:b.y,dashed},tone);
  const circle=(x:number,y:number,r:number,tone:Tone,fill=false)=>add({kind:'circle',cx:x,cy:y,r,fill},tone,fill);
  const label=(x:number,y:number,text:string,tone:Tone='ink')=>add({kind:'text',x,y,text,align:'middle'},tone);
  const poly=(points:Point[],tone:Tone)=>{if(points.length>=2)add({kind:'polyline',points},tone);};
  const arrow=(a:Point,b:Point,tone:Tone)=>{if(Math.hypot(a.x-b.x,a.y-b.y)>1e-8)add({kind:'arrow',x1:a.x,y1:a.y,x2:b.x,y2:b.y},tone);};
  const direction=(points:Point[],tone:Tone,size:number)=>{
    let best:{a:Point;b:Point;d:number}|undefined;
    for(let i=1;i<points.length;i++){const a=points[i-1]!,b=points[i]!,d=Math.abs(i-points.length/2);if(Math.hypot(b.x-a.x,b.y-a.y)>1e-8&&(!best||d<best.d))best={a,b,d};}
    if(!best)return;const dx=best.b.x-best.a.x,dy=best.b.y-best.a.y,n=Math.hypot(dx,dy),x=(best.a.x+best.b.x)/2,y=(best.a.y+best.b.y)/2;
    arrow({x:x-size*dx/n,y:y-size*dy/n},{x:x+size*dx/n,y:y+size*dy/n},tone);
  };
  if(layers.has('conductors')){
    for(const path of buildMagneticConductorPaths(p))if(path.length)poly([side(path[0]!.a),...path.map(q=>side(q.b))],'wire');
    if(p.currentI!==0&&!wire&&p.geometryType!=='uniform-helix'){
      const turns=Math.max(4,Math.min(16,Math.round(p.solenoidTurns))),zs=p.geometryType==='single-loop'?[0]:p.geometryType==='helmholtz-coil'?[-.5*R,.5*R]:Array.from({length:turns},(_,j)=>-1.2*R+2.4*R*j/(turns-1));
      for(const z of zs)for(const y of [-R,R]){
        const r=.075*R;circle(z,y,r,'wire');if(y*p.currentI>0)circle(z,y,.022*R,'wire',true);
        else{const a=r*.48;line({x:z-a,y:y-a},{x:z+a,y:y+a},'wire');line({x:z-a,y:y+a},{x:z+a,y:y-a},'wire');}
      }
    }
    if(wire&&p.currentI!==0)for(const z of [-2.5,0,2.5])arrow({x:z-.22*Math.sign(p.currentI),y:0},{x:z+.22*Math.sign(p.currentI),y:0},'wire');
  }
  if(layers.has('fieldLines3d')){
    const lines=getMagneticDisplayFieldLines(p);
    for(const points of lines){const projected=points.map(side);poly(projected,'field');direction(projected,'field',.045*R);}
  }
  if(wire){
    const center=inset??{x:2.45,y:2.0*R},ratio=inset?.ratio??1,gap=inset?.gap??.16*R,scale=.52*ratio,section=(p:{x:number;y:number}):Point=>({x:center.x+scale*p.x,y:center.y+scale*p.y});
    const half=1.1*R*ratio,lo={x:center.x-half,y:center.y-half},hi={x:center.x+half,y:center.y+half};
    add({kind:'rect',x:lo.x,y:lo.y,width:2*half,height:2*half},'muted');
    label(center.x,hi.y+gap,'横截面 x-y · +z 出纸面','muted');
    if(layers.has('fieldLines3d')){
      const mid=getMagneticDisplayFieldLines(p).filter(q=>Math.abs(q[0]?.z??99)<1e-9);
      for(const q of mid){const pts=q.map(section);poly(pts,'field');direction(pts,'field',.035*R*ratio);}
    }
    if(layers.has('conductors')){
      const xs=p.geometryType==='straight-wire'?[0]:[-.8*R,.8*R];
      for(const x of xs){const a=section({x,y:0}),r=.08*R*ratio;circle(a.x,a.y,r,'wire');
        if(p.currentI>0)circle(a.x,a.y,.022*R,'wire',true);
        if(p.currentI<0){const d=r*.55;line({x:a.x-d,y:a.y-d},{x:a.x+d,y:a.y+d},'wire');line({x:a.x-d,y:a.y+d},{x:a.x+d,y:a.y-d},'wire');}
      }
    }
    label(center.x,lo.y-gap,p.geometryType==='parallel-wires'?'侧视重合 · 截面分离':'有限导线 · 横截面','muted');
  }
  poly(s.trail.map(side),'trail');const pos=side(s.position);circle(pos.x,pos.y,Math.max(.033,.04*R),'trail',true);
  if(layers.has('handednessTriad')){
    for(const [v,tone,name] of [[s.velocity,'velocity','v'],[s.bAtParticle,'field','B'],[s.lorentzForce,'force','a洛']] as const){
      if(tone!=='velocity'&&!s.fieldDefined)continue;
      const n=Math.hypot(v.x,v.y,v.z);if(n<=1e-10)continue;
      // Same relative direction as the actual 3D vector. Projection may vanish;
      // an out-of-plane vector is indicated by a dot or cross, never a fake arrow.
      const d=side(v),size=.55*Math.max(.6,R),end={x:pos.x+size*d.x/n,y:pos.y+size*d.y/n};
      if(Math.hypot(end.x-pos.x,end.y-pos.y)<.018*R){
        const r=.07*R;circle(pos.x,pos.y,r,tone);if(v.x<0)circle(pos.x,pos.y,.02*R,tone,true);else{const h=r*.5;line({x:pos.x-h,y:pos.y-h},{x:pos.x+h,y:pos.y+h},tone);line({x:pos.x-h,y:pos.y+h},{x:pos.x+h,y:pos.y-h},tone);}
        label(pos.x+.14*R,pos.y+.14*R,name+' 垂直纸面',tone);
      }else{
        arrow(pos,end,tone);
        if(tone==='force'){
          // Keep the acceleration label alongside and beyond its arrow tip,
          // not on the shaft. Preserve the actual projected vector exactly.
          const dx=end.x-pos.x,dy=end.y-pos.y,n2=Math.hypot(dx,dy);
          const candidate=(sign:number)=>({x:end.x+(.08*dx-sign*.16*dy)*R/n2,y:end.y+(.08*dy+sign*.16*dx)*R/n2});
          const clearance=(point:Point)=>{
            let min=Infinity;
            for(const other of [s.velocity,s.bAtParticle]){
              const m=Math.hypot(other.x,other.y,other.z);
              if(m<=1e-10)continue;
              const q=side(other),ax=size*q.x/m,ay=size*q.y/m,l2=ax*ax+ay*ay;
              const t=l2>1e-16?Math.max(0,Math.min(1,((point.x-pos.x)*ax+(point.y-pos.y)*ay)/l2)):0;
              min=Math.min(min,Math.hypot(point.x-pos.x-t*ax,point.y-pos.y-t*ay),Math.hypot(point.x-pos.x-ax,point.y-pos.y-ay-.12*R));
            }
            return min;
          };
          const preferred=candidate(1),alternate=candidate(-1),gap=clearance(preferred);
          const chosen=gap<.18*R&&clearance(alternate)>gap?alternate:preferred;
          label(chosen.x,chosen.y,name,tone);
        }else if(tone==='field'&&Math.abs(end.y-pos.y)>Math.abs(end.x-pos.x)){
          // On a vertical projection, an upward-only inset can put the
          // letter B back on its own arrowhead. Offset along its normal.
          const dx=end.x-pos.x,dy=end.y-pos.y,len=Math.hypot(dx,dy);
          label(end.x-.21*R*dy/len,end.y+.21*R*dx/len,name,tone);
        }else if(tone==='field'&&p.geometryType==='finite-solenoid'){
          // Parallel v and B need two captions. Reserve the far side of
          // the tip for B instead of bumping it up into the return lines.
          label(end.x+Math.sign(end.x-pos.x)*.14*R,end.y+.12*R,name,tone);
        }else label(end.x,end.y+.12*R,name,tone);
      }
    }
  }
  return marks;
}
export function magneticProjectionBounds(s:Magnetic3dState,p:Magnetic3dParams){
  const marks=magneticProjectionScene(s,p,new Set(['conductors','fieldLines3d','handednessTriad']));
  let minX=-1,maxX=1,minY=-1,maxY=1;
  const include=(x:number,y:number,r=0)=>{minX=Math.min(minX,x-r);maxX=Math.max(maxX,x+r);minY=Math.min(minY,y-r);maxY=Math.max(maxY,y+r);};
  for(const {primitive:q} of marks){
    if(q.kind==='line'||q.kind==='arrow'){include(q.x1,q.y1);include(q.x2,q.y2);}
    else if(q.kind==='polyline'||q.kind==='trajectory')for(const v of q.points)include(v.x,v.y);
    else if(q.kind==='circle')include(q.cx,q.cy,q.r);
    else if(q.kind==='text'||q.kind==='mathLabel')include(q.x,q.y,.15);
    else if(q.kind==='rect'){include(q.x,q.y);include(q.x+q.width,q.y+q.height);}
  }
  const pad=.18*Math.max(1,p.radiusR);return {minX:minX-pad,maxX:maxX+pad,minY:minY-pad,maxY:maxY+pad};
}

/** Standalone side projection uses its own real canvas, not the web inspector.
 * Fit the initial, actual field/conductor/vector geometry once per preset or resize.
 * The uniform-field reference stays stable at Bz=0; it is camera extent only,
 * never drawn as a fictitious field. Ordinary integration does not refit. */
export function magneticSliceInitialBounds(p:Magnetic3dParams){
  const b=magneticProjectionBounds(createInitialState(p),p);
  return p.geometryType==='uniform-helix'
    ? {minX:Math.min(-2.38,b.minX),maxX:Math.max(2.38,b.maxX),minY:Math.min(-1.2,b.minY),maxY:Math.max(1.2,b.maxY)}
    : b;
}
export function resolveMagneticSliceCamera(p:Magnetic3dParams,width:number,height:number){
  const w=Math.max(1,width),h=Math.max(1,height),b=magneticSliceInitialBounds(p);
  const ppm=Math.min(Math.max(1,w-80)/(b.maxX-b.minX),Math.max(1,h-64)/(b.maxY-b.minY));
  const scale=Math.max(.0001,Math.min(20,ppm/(.24*Math.min(w,h))));
  const actualPpm=.24*Math.min(w,h)*scale;
  return {scale,offsetX:w*.05-(b.minX+b.maxX)*actualPpm/2,offsetY:(b.minY+b.maxY)*actualPpm/2};
}

const magneticChannels:readonly TelemetryChannelSpec[]=[
  {key:'vx',label:'有向速度 vx',unit:'m/s',color:'#38bdf8'},
  {key:'vy',label:'有向速度 vy',unit:'m/s',color:'#f472b6'},
  {key:'vz',label:'有向速度 vz',unit:'m/s',color:'#fbbf24'},
  {key:'speed',label:'速率',unit:'m/s',color:'#38bdf8'},
  {key:'bMagT',label:'所在处 |B|',unit:'T',color:'#fbbf24'},
  {key:'bMagMicroT',label:'所在处 |B|',unit:'μT',color:'#fbbf24'},
  {key:'z',label:'轴向位置 z',unit:'m',color:'#38bdf8'},
  {key:'ke',label:'比动能',unit:'J/kg',color:'#4ade80'},
  {key:'vDotF',label:'磁力比功率 v·a',unit:'W/kg',color:'#f472b6'}
];
export type Magnetic3dDirectTarget = {
  readonly id: string;
  readonly label: string;
  readonly keys: readonly string[];
  /** Physical model XYZ, before the ThreeStage display rotation. */
  readonly anchor: { readonly x: number; readonly y: number; readonly z: number };
  readonly anchorKind: 'conductor' | 'particle' | 'uniform-field-line';
  /** Set only when the visible 3D layer gates the target. The particle marker is always visible. */
  readonly requiredLayer?: 'conductors' | 'fieldLines3d';
};

export type Magnetic3dDirectTargetOracle = {
  readonly modelId: 'em-3d-magnetic-fields';
  readonly coordinateFrame: 'physical-model-xyz';
  readonly editPolicy: 'initial-parameters-only-at-t-zero';
  /** The shared ThreeStage must ray-pick these exact visible objects before exposing a control. */
  readonly requiresThreeRayPicker: true;
  readonly targets: readonly Magnetic3dDirectTarget[];
};

/** Model-local, geometry-backed 3D target oracle for the future ThreeStage ray-picker.
 * This is intentionally not a 2D ControlHandle: the Canvas z-y projection cannot represent
 * x-directed v⊥ and its rendered velocity-vector lengths are explicitly direction-only. */
export function magnetic3dDirectTargetOracle(params: Magnetic3dParams): Magnetic3dDirectTargetOracle {
  const targets: Magnetic3dDirectTarget[] = [];
  const particle = createInitialState(params);
  const particleKeys = ['qOverM', 'vPerp', 'vParallel'];
  if (params.geometryType === 'straight-wire') particleKeys.push('radiusR');
  targets.push({
    id: 'e10-particle-initial-conditions',
    label: '粒子初始条件',
    keys: particleKeys,
    anchor: { ...particle.position },
    anchorKind: 'particle'
  });

  if (params.geometryType === 'uniform-helix') {
    if (params.uniformBz !== 0) {
      const centreLine = getMagneticDisplayFieldLines(params).find(line =>
        line.length >= 2 && line.every(point => Math.abs(point.x) < 1e-10 && Math.abs(point.y) < 1e-10)
      );
      if (centreLine && centreLine.length >= 2) {
        const first = centreLine[0]!;
        const last = centreLine[centreLine.length - 1]!;
        const anchor = { x: (first.x + last.x) / 2, y: (first.y + last.y) / 2, z: (first.z + last.z) / 2 };
        targets.push({
          id: 'e10-uniform-field',
          label: '匀强磁场',
          keys: ['uniformBz'],
          anchor,
          anchorKind: 'uniform-field-line',
          requiredLayer: 'fieldLines3d'
        });
      }
    }
    return {
      modelId: 'em-3d-magnetic-fields',
      coordinateFrame: 'physical-model-xyz',
      editPolicy: 'initial-parameters-only-at-t-zero',
      requiresThreeRayPicker: true,
      targets
    };
  }

  const paths = buildMagneticConductorPaths(params);
  const centralSegment = paths[0]?.[Math.floor((paths[0]?.length ?? 0) / 2)];
  if (centralSegment) {
    const keys = ['currentI'];
    if (['single-loop', 'helmholtz-coil', 'finite-solenoid', 'parallel-wires'].includes(params.geometryType)) keys.push('radiusR');
    if (params.geometryType === 'finite-solenoid') keys.push('solenoidTurns');
    targets.push({
      id: 'e10-current-carrying-conductor',
      label: '实际载流线圈 / 导线',
      keys,
      anchor: { ...centralSegment.a },
      anchorKind: 'conductor',
      requiredLayer: 'conductors'
    });
  }
  return {
    modelId: 'em-3d-magnetic-fields',
    coordinateFrame: 'physical-model-xyz',
    editPolicy: 'initial-parameters-only-at-t-zero',
    requiresThreeRayPicker: true,
    targets
  };
}

export const em3dMagneticFieldsPlugin = Object.assign(defineSimulationPlugin<Magnetic3dParams, Magnetic3dState>({
  meta: {
    id: 'em-3d-magnetic-fields',
    title: '3D 电磁空间场与左手/右手定则 (E10)',
    textbookRef: '人教版 选择性必修二 第一章 & 必修三 第十三章',
    curriculumTags: ['物理观念', '科学思维', '科学探究'],
    difficulty: '压轴专题',
    version: '2.0.0'
  },
  renderMode: 'three3d',
  defaultView:{minScale:.0001,scale:(p,v)=>Math.max(.0001,Math.min((v.width-50)/(p.geometryType==='straight-wire'||p.geometryType==='parallel-wires'?9.5:8*Math.max(.65,p.radiusR)),(v.height-50)/(p.geometryType==='straight-wire'||p.geometryType==='parallel-wires'?5.2*Math.max(.65,p.radiusR):6.5*Math.max(.65,p.radiusR)))/(.24*Math.min(v.width,v.height))),offsetRatioX:.05},
  paramSchema,
  getParamFields:p=>{const keys=p.geometryType==='uniform-helix'?['geometryType','uniformBz','qOverM','vPerp','vParallel']:p.geometryType==='finite-solenoid'?['geometryType','currentI','radiusR','solenoidTurns','qOverM','vPerp','vParallel']:p.geometryType==='straight-wire'?['geometryType','currentI','qOverM','vPerp','vParallel','radiusR']:['geometryType','currentI','radiusR','qOverM','vPerp','vParallel'];return keys.flatMap(k=>paramSchema.filter(f=>f.key===k)).map(f=>f.key==='qOverM'?{...f,label:'有向荷质比 q/m',unit:p.geometryType==='uniform-helix'?'C/kg':'×10⁶ C/kg'}:f.key==='radiusR'&&p.geometryType==='straight-wire'?{...f,label:'初始位置与场线采样尺度 R'}:f.key==='radiusR'&&p.geometryType==='parallel-wires'?{...f,label:'半间距 = 0.8R'}:f.key==='vPerp'&&p.geometryType!=='uniform-helix'?{...f,label:'初始 x 向速度'}:f.key==='vParallel'?{...f,label:'初始 z 向速度'}:f);},
  presets: magnetic3dPresets,
  engine: {
    createInitialState,
    step: stepMagnetic3d,
    computeObservables,
    checkInvariants
  },
  layers: [
    { id: 'conductors', label: '3D 载流线圈/导线', defaultVisible: true },
    { id: 'fieldLines3d', label: '3D Biot-Savart 空间磁感线', defaultVisible: true },
    { id: 'handednessTriad', label: '速度、磁场与洛伦兹加速度', defaultVisible: true }
  ],
  telemetryChannels:magneticChannels,
  getTelemetryChannels:p=>(p.geometryType==='uniform-helix'?['vx','vy','vz','speed','bMagT','z','ke','vDotF']:['speed','bMagMicroT','vx','vy','vz','z','ke','vDotF']).flatMap(k=>magneticChannels.filter(c=>c.key===k)),
  getControlHandles:(_s,p)=>{
    if(p.geometryType==='uniform-helix'){
      return [{
        id:'v-perp',
        label:`v⊥=${p.vPerp.toFixed(1)} m/s`,
        position:{x:0,y:p.vPerp*0.5},
        origin:{x:0,y:0},
        handleKind:'vector',
        requiredLayer:'handednessTriad',
        showWhenIdle:false,
        color:'#4ade80',
        onDrag:wp=>{
          if(!Number.isFinite(wp.y))return {vPerp:p.vPerp};
          return {vPerp:Number(Math.max(0,Math.min(3,Math.round(Math.abs(wp.y)*20)/10)).toFixed(1))};
        }
      }];
    }
    return [{
      id:'conductor-radius',
      label:`R=${p.radiusR.toFixed(1)} m`,
      position:{x:0,y:p.radiusR},
      origin:{x:0,y:0},
      handleKind:'radius',
      requiredLayer:'conductors',
      showWhenIdle:false,
      color:'#38bdf8',
      onDrag:wp=>{
        if(!Number.isFinite(wp.x)||!Number.isFinite(wp.y))return {radiusR:p.radiusR};
        const r=Math.hypot(wp.x,wp.y);
        return {radiusR:Number(Math.max(0.4,Math.min(1.6,Math.round(r*10)/10)).toFixed(1))};
      }
    }];
  },
  sceneSerializer: {
    exportScene: (_s, params) => ({
      schemaVersion: '2.0',
      modelId: 'em-3d-magnetic-fields',
      title: '3D 电磁空间场',
      params
    }),
    importScene: (dsl) => dsl.params as Partial<Magnetic3dParams>
  },
  exportDiagramIR:(s,p)=>{
    const viewBox=magneticProjectionBounds(s,p),marks=magneticProjectionScene(s,p,new Set(['conductors','fieldLines3d','handednessTriad']));
    // All nine stock lessons use a monochrome teaching worksheet. Retain
    // custom parameter exports, including paired wires, on their legacy path.
    const stock=magnetic3dPresets.find(spec=>Object.entries(spec.params).every(([key,value])=>p[key as keyof Magnetic3dParams]===value));
    if(stock){
      const primitives:DiagramPrimitive[]=marks.map(({primitive:q,tone})=>{
        if(q.kind==='polyline'&&tone==='field')return {...q,dashed:true};
        if(q.kind==='polyline'&&tone==='trail')return {kind:'trajectory',points:q.points,strokeWidth:3};
        if(q.kind==='polyline'&&tone==='wire')return {kind:'trajectory',points:q.points,strokeWidth:2.5};
        if(q.kind==='text')return {...q,svgFontSize:18};
        return q;
      });
      // Maintain the exact projected coordinates and one isotropic scale.
      // Reserve text strips outside the sampled geometry, not over the field.
      const span=Math.max(viewBox.maxX-viewBox.minX,viewBox.maxY-viewBox.minY,1);
      const cx=(viewBox.minX+viewBox.maxX)/2;
      const row=span*.061,top=viewBox.maxY,bottom=viewBox.minY;
      const text=(y:number,value:string,size=20)=>primitives.push({kind:'text',x:cx,y,text:value,align:'middle',svgFontSize:size});
      text(top+row*2.7,'空间磁场 · '+stock.name.split('（')[0]!,25);
      text(top+row*1.4,'z-y 侧投影（横向 z，纵向 y，-x 出纸面） · 矢量长度仅示意',19);
      const obs=computeObservables(s);
      const fmt=(v:number)=>Math.abs(v)<1e-10?'0':Number(v.toPrecision(4)).toString();
      const uniform=p.geometryType==='uniform-helix';
      text(bottom-row*.8,uniform?'Bz='+fmt(p.uniformBz)+' T   ·   q/m='+fmt(p.qOverM)+' C/kg':'I='+fmt(p.currentI)+' A   ·   q/m='+fmt(p.qOverM)+' × 10⁶ C/kg',21);
      text(bottom-row*1.9,'t='+s.t.toFixed(5)+' s   ·   |v|='+fmt(obs.speed!)+' m/s   ·   v_z='+fmt(s.velocity.z)+' m/s',20);
      text(bottom-row*3.0,s.fieldDefined?'|B|='+fmt(obs.bMagT!)+' T   ·   |a洛|='+fmt(Math.hypot(s.lorentzForce.x,s.lorentzForce.y,s.lorentzForce.z))+' m/s²':'理想丝线奇异点：磁场未定义，停止积分',20);
      text(bottom-row*4.1,'虚线：磁感线   粗实线：导体 / 已走轨迹   箭头：方向   ⊙ / ⊗：出 / 入纸面',18);
      viewBox.minX-=span*.04;viewBox.maxX+=span*.04;viewBox.maxY+=row*3.3;viewBox.minY-=row*4.6;
      return {width:960,height:680,viewBox,title:'空间磁场二维侧投影（矢量长度仅示意）',primitives};
    }
    const primitives=marks.map(m=>m.primitive);
    const caption=p.geometryType==='uniform-helix'?'Bz='+p.uniformBz.toFixed(2)+' T · q/m='+p.qOverM.toFixed(2)+' C/kg':'I='+p.currentI.toFixed(2)+' A · z-y 侧投影';
    primitives.push({kind:'text',x:(viewBox.minX+viewBox.maxX)/2,y:viewBox.maxY+.08,text:caption,align:'middle'});
    viewBox.maxY+=.35;
    return {width:960,height:540,viewBox,title:'空间磁场二维侧投影（矢量长度仅示意）',primitives};
  },
  renderCanvas:(ctx,s,p,v,layers)=>{
    const m=createWorldMapper(v),paper=v.theme==='projector',colors:Record<Tone,string>=paper?{wire:'#92400e',field:'#0369a1',trail:'#b45309',velocity:'#92400e',force:'#be123c',muted:'#475569',ink:'#0f172a'}:{wire:'#eabf94',field:'#67e8f9',trail:'#fbbf24',velocity:'#fbbf24',force:'#fb7185',muted:'#94a3b8',ink:'#e2e8f0'};
    const labels:CanvasLabel[]=[];ctx.save();ctx.lineCap='round';ctx.lineJoin='round';
    const projectionFont=Math.max(12,Math.min(26,Math.round(12*Math.min(v.width/850,v.height/500))));
    const projectionCaption='z-y 侧投影 · z 向右 · y 向上';
    const noForce=p.geometryType==='uniform-helix'&&(p.uniformBz===0||p.vPerp===0||p.qOverM===0);
    const boundaryCaption=p.uniformBz===0?'B=0 · 无洛伦兹力':p.vPerp===0?'沿轴向入射 · 无洛伦兹力':'q/m=0 · 无洛伦兹力';
    const reserved=[...(v.hostLabelObstacles??[])];
    // The transverse x-y section is a detached inset, NOT a particle
    // position in the main z-y coordinate system. Keep its frame clear of
    // the top legend and floating right inspector on the teacher surface.
    // Preserve isotropic scale and separate it from the -2 m field stroke.
    const wireInset=()=>{
      const origin=m.toScreen(0,0);
      const half=Math.max(22,Math.min(v.width*.14,(Math.min(v.height*.65,origin.y)-146)/2));
      const at=Math.max(half+16,Math.min(v.width*.237,m.toX(-2)-half-24));
      return {x:(at-origin.x)/m.ppm,y:(origin.y-82-half)/m.ppm,
        ratio:half/(1.1*Math.max(.2,p.radiusR)*m.ppm),gap:(projectionFont*.6+6)/m.ppm};
    };
    const inset=p.geometryType==='straight-wire'&&v.width>=600&&v.height>=440?wireInset():undefined;
    for(const [i,{primitive:q,tone,solid}] of magneticProjectionScene(s,p,layers,inset).entries()){
      const color=colors[tone];ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=tone==='field'?1.2:tone==='muted'?1.2:2.4;
      ctx.globalAlpha=tone==='field'&&q.kind==='polyline'?.55:1;ctx.shadowBlur=!paper&&tone!=='muted'&&q.kind!=='text'?tone==='field'?3:6:0;ctx.shadowColor=color;
      if(q.kind==='text'){const a=m.toScreen(q.x,q.y);labels.push({id:'e10-flat-'+i,x:a.x,y:a.y,text:q.text,color,font:projectionFont+'px sans-serif',height:projectionFont+5});}
      else if(q.kind==='line'||q.kind==='arrow'){
        const a=m.toScreen(q.x1,q.y1),b=m.toScreen(q.x2,q.y2);ctx.setLineDash(q.dashed?[4,4]:[]);ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.stroke();ctx.setLineDash([]);
        if(q.kind==='arrow'){const dx=b.x-a.x,dy=b.y-a.y,n=Math.hypot(dx,dy);if(n>1){const u=dx/n,w=dy/n,h=Math.min(10,Math.max(3,n*.36));ctx.beginPath();ctx.moveTo(b.x,b.y);ctx.lineTo(b.x-h*u+h*.55*w,b.y-h*w-h*.55*u);ctx.lineTo(b.x-h*u-h*.55*w,b.y-h*w+h*.55*u);ctx.closePath();ctx.fill();}}
      }else if(q.kind==='polyline'||q.kind==='trajectory'){
        const points=q.points;if(!points.length)continue;const a=m.toScreen(points[0]!.x,points[0]!.y);ctx.beginPath();ctx.moveTo(a.x,a.y);for(const point of points.slice(1)){const b=m.toScreen(point.x,point.y);ctx.lineTo(b.x,b.y);}ctx.stroke();
      }else if(q.kind==='circle'){const a=m.toScreen(q.cx,q.cy);ctx.beginPath();ctx.arc(a.x,a.y,Math.max(q.fill?1.5:2.8,m.len(q.r)),0,2*Math.PI);if(solid)ctx.fill();else ctx.stroke();}
      else if(q.kind==='rect'){const a=m.toScreen(q.x,q.y+q.height),b=m.toScreen(q.x+q.width,q.y);ctx.strokeRect(a.x,a.y,b.x-a.x,b.y-a.y);}
    }
    ctx.globalAlpha=1;ctx.shadowBlur=0;
    // Explicitly name the actual 2D projection rather than pretend the
    // standalone worksheet is a rotatable spatial scene.
    ctx.font=projectionFont+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillStyle=colors.ink;
    const drawCaption=(value:string,y:number)=>{
      const width=ctx.measureText(value).width;
      if(width+12>v.width)return;
      ctx.fillText(value,v.width/2,y);
      reserved.push({x:v.width/2,y,width:width+8,height:projectionFont+6});
    };
    drawCaption(projectionCaption,projectionFont/2+6);
    if(noForce)drawCaption(boundaryCaption,v.height-projectionFont/2-6);
    resolveAndDrawLabels(ctx,labels,v.width,v.height,reserved);ctx.restore();
  },
  getForceVectors: (state) => {
    if(!state.fieldDefined)return [];
    const origin = {
      x: state.position.z,
      y: state.position.y
    };
    const acceleration = state.lorentzForce;
    return [
      {
        id: 'lorentz-acceleration',
        label: 'a洛 = (q/m)v×B',
        origin,
        force: { x: acceleration.z, y: acceleration.y },
        color: '#fb7185',
        category: 'magnetic',
        unit: 'm/s²'
      }
    ];
  },
  referenceFrames: [
    {
      id: 'helical-particle',
      label: '带电粒子随动参考系 (2D 投影)',
      getOrigin: (state) => ({
        x: state.position.z,
        y: state.position.y
      }),
      getVelocity: (state) => ({
        x: state.velocity.z,
        y: state.velocity.y
      })
    }
  ],
  formatFormulas: (state, params): import('@physforge/sim-sdk').FormulaDisplayItem[] => {
    if(!state.fieldDefined)return [{id:'ideal-filament',label:'理想丝线奇异点 · 场无定义',latex:'\\text{理想丝线处不提供磁场测量}'}];
    const obs = computeObservables(state);
    const speed = obs.speed ?? 0;
    const specificEnergy = obs.ke ?? 0;
    const specificPower = obs.vDotF ?? 0;
    if (params.geometryType === 'uniform-helix') {
      const omega = Math.abs(params.qOverM * params.uniformBz);
      const vPerp = Math.hypot(state.velocity.x, state.velocity.y);
      const gyration = omega > 0 && vPerp > 1e-12
        ? `\\begin{aligned}R&=${(vPerp / omega).toFixed(3)}\\text{ m}\\\\ T&=${(2 * Math.PI / omega).toFixed(3)}\\text{ s}\\end{aligned}`
        : '\\begin{gathered}\\text{零磁力：直线运动或静止，}\\\\\\text{无实际回旋}\\end{gathered}';
      return [{
        id: 'uniform-helix-state', label: '均匀磁场中的实际速度与回旋参数',
        latex: '\\omega_c=|qB_z/m|,\\quad R=v_\\perp/\\omega_c',
        substitutedLatex: gyration
      }, {
        id: 'uniform-velocity-state', label: '速度分量与比动能',
        latex: 'v^2=v_\\perp^2+v_\\parallel^2',
        substitutedLatex: `\\begin{aligned}v_\\parallel&=${state.velocity.z.toFixed(3)}\\text{ m/s}\\\\v_\\perp&=${vPerp.toFixed(3)}\\text{ m/s}\\\\K/m&=${specificEnergy.toFixed(3)}\\text{ J/kg}\\end{aligned}`
      }];
    }
    const currentField = {
      id: 'biot-savart-lorentz', label: '3D 毕奥—萨伐尔磁场与洛伦兹加速度',
      latex: '\\begin{aligned}d\\mathbf B&=\\frac{\\mu_0 I}{4\\pi}\\frac{d\\boldsymbol\\ell\\times\\mathbf r}{r^3}\\\\\\mathbf a&=\\frac{q}{m}\\mathbf v\\times\\mathbf B\\end{aligned}',
      substitutedLatex: `\\begin{aligned}|B|&=${(obs.bMagMicroT ?? 0).toFixed(3)}\\,\\mu\\text{T}\\\\v&=${speed.toFixed(3)}\\text{ m/s}\\\\K/m&=${specificEnergy.toFixed(3)}\\text{ J/kg}\\\\\\mathbf v\\cdot\\mathbf a&=${specificPower.toFixed(6)}\\text{ W/kg}\\end{aligned}`
    };
    if (params.geometryType === 'finite-solenoid') return [{
      id: 'local-helical-motion', label: '局部匀强磁场近似下的螺旋运动',
      latex: '\\begin{aligned}\\text{局部匀强近似}\\\\ R &= \\frac{mv_\\perp}{|q|B}\\\\ T &= \\frac{2\\pi m}{|q|B}\\end{aligned}',
    }, currentField];
    return [currentField];
  }
}), { storyDecks: magnetic3dStoryDecks, liveFormulas, resolveMagneticSliceCamera, getDirect3DTargetOracle: magnetic3dDirectTargetOracle, spatial3D: { flattenPlane: 'xy' as const, defaultVisibleHeight: 4.8, sceneDepthRadius: 6,
  default3DAzimuthRad: 0.46, default3DPolarRad: 1.30 } });

export default em3dMagneticFieldsPlugin;
